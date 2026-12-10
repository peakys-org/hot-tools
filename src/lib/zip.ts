import JSZip from "jszip";

export type ZipEntry = {
  /** ZIP 内でのパス（"dir/sub/file.txt" のように "/" 区切り） */
  path: string;
  data: Blob | ArrayBuffer | Uint8Array | string;
  lastModified?: number;
};

export type CreateZipOptions = {
  /** 0（無圧縮・最速）〜 9（最大圧縮）。省略時は 6 */
  compressionLevel?: number;
  /** 0〜100 の進捗率と、処理中のファイル名を受け取る */
  onProgress?: (percent: number, currentFile: string | null) => void;
  /**
   * すべてのファイルをこのフォルダの下に入れる（"2026/課題1/氏名" のように "/" 区切り）。
   * ZIP を展開すると、ファイルは展開先からこの相対パスの下に置かれる。
   */
  rootDir?: string;
};

/**
 * <input type="file"> の File を ZipEntry に変換する。
 * webkitdirectory でフォルダを選んだ場合は webkitRelativePath を使い、フォルダ構造を保つ。
 */
export function filesToEntries(files: FileList | File[]): ZipEntry[] {
  return Array.from(files).map((file) => ({
    path: file.webkitRelativePath || file.name,
    data: file,
    lastModified: file.lastModified,
  }));
}

/** パスを正規化する（"\" を "/" に、先頭の "/" と "./"・"../" を取り除く） */
function normalizePath(path: string): string {
  return path
    .replace(/\\/g, "/")
    .split("/")
    .filter((seg) => seg !== "" && seg !== "." && seg !== "..")
    .join("/");
}

/** Windows でファイル名やフォルダ名に使えない文字 */
const INVALID_CHARS = /[<>:"|?*\u0000-\u001f]/;
/** Windows で予約されていて、フォルダ名に使えない名前 */
const RESERVED_NAMES = /^(con|prn|aux|nul|com[1-9]|lpt[1-9])(\..*)?$/i;

export type RootDirCheck =
  | { ok: true; path: string }
  | { ok: false; reason: string };

/**
 * 親フォルダの指定を確かめ、"/" 区切りの相対パスに整える。
 * 空欄なら path は "" になる。どの OS で展開しても同じフォルダ構成になるよう、
 * Windows で使えない名前は受け付けない。
 */
export function checkRootDir(input: string): RootDirCheck {
  const segments = input
    .trim()
    .replace(/\\/g, "/")
    .split("/")
    .filter((seg) => seg !== "" && seg !== ".");
  for (const seg of segments) {
    if (seg === "..") {
      return { ok: false, reason: "「..」は使えません。展開先より上のフォルダは指定できません。" };
    }
    if (INVALID_CHARS.test(seg)) {
      return { ok: false, reason: `「${seg}」には使えない文字が含まれています（< > : " | ? *）。` };
    }
    if (/[. ]$/.test(seg)) {
      return { ok: false, reason: `「${seg}」のように、末尾が「.」や空白のフォルダ名は使えません。` };
    }
    if (RESERVED_NAMES.test(seg)) {
      return { ok: false, reason: `「${seg}」は Windows で予約されているため、フォルダ名に使えません。` };
    }
  }
  return { ok: true, path: segments.join("/") };
}

/** ZIP 内のパスが重なったときに createZip が投げるエラー */
export class DuplicatePathError extends Error {
  constructor(
    /** 先に登録されていたパス */
    readonly existing: string,
    /** 重なった新しいパス */
    readonly duplicate: string,
  ) {
    super(
      existing === duplicate
        ? `同じ名前のファイルがあります: ${duplicate}`
        : `名前が重なっています: ${existing} と ${duplicate}`,
    );
    this.name = "DuplicatePathError";
  }
}

/**
 * 正規化済みのパスを登録し、既存のパスと重なれば DuplicatePathError を投げる。
 * Windows や macOS で解凍したときの衝突を防ぐため、大文字と小文字は区別しない。
 * ファイルと同名のフォルダ（"a" と "a/b.txt"）も重なりとみなす。
 */
function registerPath(
  path: string,
  files: Map<string, string>,
  dirs: Map<string, string>,
): void {
  const key = path.toLowerCase();
  const existing = files.get(key) ?? dirs.get(key);
  if (existing !== undefined) throw new DuplicatePathError(existing, path);

  const segments = path.split("/");
  for (let i = 1; i < segments.length; i++) {
    const dir = segments.slice(0, i).join("/");
    const dirKey = dir.toLowerCase();
    const file = files.get(dirKey);
    if (file !== undefined) throw new DuplicatePathError(file, path);
    if (!dirs.has(dirKey)) dirs.set(dirKey, `${dir}/`);
  }
  files.set(key, path);
}

/**
 * エントリをまとめて ZIP の Blob を作る。
 * 正規化後のパスが重なると DuplicatePathError を投げる。
 * rootDir が不正なときは、checkRootDir の理由を載せた Error を投げる。
 */
export async function createZip(
  entries: ZipEntry[],
  { compressionLevel = 6, onProgress, rootDir = "" }: CreateZipOptions = {},
): Promise<Blob> {
  if (entries.length === 0) {
    throw new Error("ZIP に入れるファイルがありません");
  }
  const root = checkRootDir(rootDir);
  if (!root.ok) throw new Error(root.reason);

  const zip = new JSZip();
  const files = new Map<string, string>(); // 小文字のキー → 元のパス
  const dirs = new Map<string, string>(); // 小文字のキー → 元のフォルダパス（末尾に "/"）

  for (const entry of entries) {
    const relative = normalizePath(entry.path);
    if (!relative) continue;
    const path = root.path ? `${root.path}/${relative}` : relative;
    registerPath(path, files, dirs);
    zip.file(path, entry.data, { date: entry.lastModified ? new Date(entry.lastModified) : undefined,});
  }

  return zip.generateAsync(
    {
      type: "blob",
      mimeType: "application/zip",
      compression: compressionLevel > 0 ? "DEFLATE" : "STORE",
      compressionOptions: { level: Math.min(Math.max(compressionLevel, 1), 9) },
    },
    onProgress ? (meta) => onProgress(meta.percent, meta.currentFile ?? null) : undefined,
  );
}

/** Blob をファイルとしてダウンロードさせる */
export function downloadBlob(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = fileName.endsWith(".zip") ? fileName : `${fileName}.zip`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  // クリック直後に revoke すると一部ブラウザでダウンロードが失敗するため少し待つ
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** File の配列を ZIP 化してそのままダウンロードする */
export async function zipAndDownload(
  files: FileList | File[],
  zipName: string,
  options?: CreateZipOptions,
): Promise<void> {
  const blob = await createZip(filesToEntries(files), options);
  downloadBlob(blob, zipName);
}
