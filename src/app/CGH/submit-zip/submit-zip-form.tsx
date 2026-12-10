"use client";

import { useState, useSyncExternalStore, type ChangeEvent, type DragEvent } from "react";
import {
  checkRootDir,
  createZip,
  downloadBlob,
  DuplicatePathError,
  filesToEntries,
  type ZipEntry,
} from "@/lib/zip";
import {
  INITIAL_ROOT_DIR,
  readRootDir,
  readRootDirOnServer,
  subscribeRootDir,
  writeRootDir,
} from "./root-dir-store";

/** 画面に並べる 1 行。ユーザーが直接選んだファイルまたはフォルダ */
type Item = {
  name: string;
  kind: "file" | "folder";
  entries: ZipEntry[];
  size: number;
};

type Message = { kind: "error" | "info"; text: string };

const DEFAULT_ZIP_NAME = "submit";
/** ZIP ファイル名の入力欄に最初から入れておく値。「すべて外す」でもこの値に戻す */
const INITIAL_ZIP_NAME = "CGH";

/** ZipEntry を、パスの先頭の名前(選んだファイル名やフォルダ名)ごとにまとめる */
function groupEntries(entries: ZipEntry[]): Item[] {
  const items = new Map<string, Item>();
  for (const entry of entries) {
    const slash = entry.path.indexOf("/");
    const name = slash === -1 ? entry.path : entry.path.slice(0, slash);
    let item = items.get(name);
    if (!item) {
      item = { name, kind: slash === -1 ? "file" : "folder", entries: [], size: 0 };
      items.set(name, item);
    }
    item.entries.push(entry);
    item.size += entry.data instanceof Blob ? entry.data.size : 0;
  }
  return [...items.values()];
}

/** ドロップされたファイルやフォルダを再帰的にたどって ZipEntry を集める */
async function collectEntries(entry: FileSystemEntry, out: ZipEntry[]): Promise<void> {
  if (entry.isFile) {
    const file = await new Promise<File>((resolve, reject) =>
      (entry as FileSystemFileEntry).file(resolve, reject),
    );
    out.push({
      path: entry.fullPath.replace(/^\/+/, ""),
      data: file,
      lastModified: file.lastModified,
    });
  } else if (entry.isDirectory) {
    const reader = (entry as FileSystemDirectoryEntry).createReader();
    // readEntries は一度に全件を返すとは限らないため、空になるまで繰り返す
    for (;;) {
      const batch = await new Promise<FileSystemEntry[]>((resolve, reject) =>
        reader.readEntries(resolve, reject),
      );
      if (batch.length === 0) break;
      for (const child of batch) await collectEntries(child, out);
    }
  }
}

/**
 * 選んだものの名前から ZIP ファイル名の既定値を作る。
 * ファイルは拡張子を外す("report.pdf" → "report")。先頭の "." は拡張子とみなさない。
 */
function zipNameFor(item: Item): string {
  if (item.kind === "folder") return item.name;
  const dot = item.name.lastIndexOf(".");
  return dot > 0 ? item.name.slice(0, dot) : item.name;
}

function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  const units = ["KB", "MB", "GB"];
  let value = bytes / 1024;
  let unit = 0;
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024;
    unit++;
  }
  return `${value.toFixed(value < 10 ? 1 : 0)} ${units[unit]}`;
}

export default function SubmitZipForm() {
  const [items, setItems] = useState<Item[]>([]);
  const [zipName, setZipName] = useState(INITIAL_ZIP_NAME);
  const rootDir = useSyncExternalStore(subscribeRootDir, readRootDir, readRootDirOnServer);
  const [message, setMessage] = useState<Message | null>(null);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState<number | null>(null);
  const [dragging, setDragging] = useState(false);

  const totalFiles = items.reduce((sum, item) => sum + item.entries.length, 0);
  const totalSize = items.reduce((sum, item) => sum + item.size, 0);
  const defaultName = items.length > 0 ? zipNameFor(items[0]) : DEFAULT_ZIP_NAME;
  const root = checkRootDir(rootDir);
  // 展開後の置かれ方を見せるための例。選んだものがあれば先頭のファイルを使う
  const sampleName = items[0]?.entries[0]?.path ?? "report.pdf";

  /** 選んだものを追加する。すでにある名前と重なるものは追加せず、エラーで知らせる */
  function addEntries(entries: ZipEntry[]) {
    if (entries.length === 0) {
      setMessage({ kind: "error", text: "ファイルが見つかりませんでした。空のフォルダは追加できません。" });
      return;
    }
    // 解凍時の衝突を防ぐため、大文字と小文字は区別せずに比べる
    const taken = new Set(items.map((item) => item.name.toLowerCase()));
    const accepted: Item[] = [];
    const rejected: string[] = [];
    for (const item of groupEntries(entries)) {
      const key = item.name.toLowerCase();
      if (taken.has(key)) {
        rejected.push(item.name);
      } else {
        taken.add(key);
        accepted.push(item);
      }
    }
    setItems([...items, ...accepted]);
    setMessage(
      rejected.length > 0
        ? {
            kind: "error",
            text: `同じ名前のファイルかフォルダがすでに選ばれているため、追加しませんでした: ${rejected.join("、")}`,
          }
        : null,
    );
  }

  function handleInput(event: ChangeEvent<HTMLInputElement>) {
    const files = event.target.files;
    if (files && files.length > 0) addEntries(filesToEntries(files));
    // 同じものを選び直しても change が発生するように空にしておく
    event.target.value = "";
  }

  async function handleDrop(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    setDragging(false);
    if (busy) return;

    // DataTransfer はイベントの処理中しか読めないので、await の前に取り出す
    const fsEntries = Array.from(event.dataTransfer.items)
      .filter((item) => item.kind === "file")
      .map((item) => item.webkitGetAsEntry())
      .filter((entry): entry is FileSystemEntry => entry !== null);
    const files = Array.from(event.dataTransfer.files);

    if (fsEntries.length === 0) {
      addEntries(filesToEntries(files));
      return;
    }
    setBusy(true);
    try {
      const entries: ZipEntry[] = [];
      for (const entry of fsEntries) await collectEntries(entry, entries);
      addEntries(entries);
    } catch {
      setMessage({ kind: "error", text: "ドロップされたファイルを読み込めませんでした。" });
    } finally {
      setBusy(false);
    }
  }

  function removeItem(name: string) {
    setItems(items.filter((item) => item.name !== name));
    setMessage(null);
  }

  /** 選んだものを外し、展開先のフォルダと ZIP ファイル名を初期値に戻す */
  function clearItems() {
    setItems([]);
    writeRootDir(INITIAL_ROOT_DIR);
    setZipName(INITIAL_ZIP_NAME);
    setMessage(null);
  }

  async function handleCreate() {
    setBusy(true);
    setProgress(0);
    setMessage(null);
    try {
      const blob = await createZip(
        items.flatMap((item) => item.entries),
        {
          onProgress: (percent) => setProgress(Math.floor(percent)),
          rootDir: root.ok ? root.path : rootDir,
        },
      );
      const name = zipName.trim() || defaultName;
      downloadBlob(blob, name);
      setMessage({ kind: "info", text: `${name.endsWith(".zip") ? name : `${name}.zip`} を作成しました。` });
    } catch (error) {
      setMessage({
        kind: "error",
        text:
          error instanceof DuplicatePathError
            ? `${error.message}。どちらかの名前を変えてから選び直してください。`
            : "ZIP ファイルを作成できませんでした。",
      });
    } finally {
      setBusy(false);
      setProgress(null);
    }
  }

  const buttonClass =
    "inline-flex h-10 cursor-pointer items-center justify-center rounded-full border border-black/10 px-4 text-sm font-medium transition-colors hover:bg-black/5 has-[:disabled]:cursor-not-allowed has-[:disabled]:opacity-50 dark:border-white/15 dark:hover:bg-white/10";

  return (
    <div className="flex flex-col gap-6">
      <div
        onDragOver={(event) => {
          event.preventDefault();
          if (!busy) setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={handleDrop}
        className={`flex flex-col items-center gap-4 rounded-2xl border-2 border-dashed px-6 py-10 text-center transition-colors ${
          dragging
            ? "border-blue-500 bg-blue-50 dark:bg-blue-950/40"
            : "border-black/15 dark:border-white/20"
        }`}
      >
        <p className="text-sm text-zinc-600 dark:text-zinc-400">
          ここにファイルやフォルダをドロップするか、ボタンから選んでください。
        </p>
        <div className="flex flex-wrap justify-center gap-3">
          <label className={buttonClass}>
            ファイルを選ぶ
            <input type="file" multiple className="sr-only" disabled={busy} onChange={handleInput} />
          </label>
          <label className={buttonClass}>
            フォルダを選ぶ
            <input
              type="file"
              className="sr-only"
              disabled={busy}
              onChange={handleInput}
              // webkitdirectory は React の型定義にないため、DOM に直接付ける
              ref={(input) => input?.setAttribute("webkitdirectory", "")}
            />
          </label>
        </div>
      </div>

      {message && (
        <p
          role={message.kind === "error" ? "alert" : "status"}
          className={`rounded-lg px-4 py-3 text-sm ${
            message.kind === "error"
              ? "bg-red-50 text-red-800 dark:bg-red-950/50 dark:text-red-200"
              : "bg-green-50 text-green-800 dark:bg-green-950/50 dark:text-green-200"
          }`}
        >
          {message.text}
        </p>
      )}

      {items.length > 0 && (
        <section className="flex flex-col gap-3">
          <div className="flex items-baseline justify-between">
            <h2 className="text-sm font-semibold">
              選んだもの({totalFiles} ファイル、{formatSize(totalSize)})
            </h2>
            <button
              type="button"
              onClick={clearItems}
              disabled={busy}
              className="cursor-pointer text-sm text-zinc-600 underline-offset-4 hover:underline disabled:cursor-not-allowed disabled:opacity-50 dark:text-zinc-400"
            >
              すべて外す
            </button>
          </div>
          <ul className="divide-y divide-black/10 rounded-xl border border-black/10 dark:divide-white/15 dark:border-white/15">
            {items.map((item) => (
              <li key={item.name} className="flex items-center gap-3 px-4 py-3 text-sm">
                <span aria-hidden className="text-base">
                  {item.kind === "folder" ? "📁" : "📄"}
                </span>
                <span className="min-w-0 flex-1 truncate font-medium" title={item.name}>
                  {item.name}
                </span>
                <span className="shrink-0 text-zinc-500">
                  {item.kind === "folder" && `${item.entries.length} ファイル、`}
                  {formatSize(item.size)}
                </span>
                <button
                  type="button"
                  onClick={() => removeItem(item.name)}
                  disabled={busy}
                  aria-label={`${item.name} を外す`}
                  className="shrink-0 cursor-pointer rounded-full px-2 text-zinc-500 hover:bg-black/5 hover:text-zinc-900 disabled:cursor-not-allowed disabled:opacity-50 dark:hover:bg-white/10 dark:hover:text-zinc-100"
                >
                  ✕
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="flex flex-col gap-3">
        <label className="flex flex-col gap-1 text-sm">
          <span className="font-semibold">展開先のフォルダ(任意)</span>
          <span className="text-zinc-600 dark:text-zinc-400">
            指定すると、すべてのファイルをこのフォルダの下に入れます。「/」で区切ると階層を作れます。この値はブラウザに保存され、再読み込みしても残ります。
          </span>
          <input
            type="text"
            value={rootDir}
            onChange={(event) => writeRootDir(event.target.value)}
            placeholder="Work/Shots/ep06/s000"
            disabled={busy}
            aria-invalid={!root.ok}
            aria-describedby="root-dir-note"
            className="h-10 rounded-lg border border-black/15 bg-transparent px-3 outline-none focus:border-blue-500 aria-[invalid=true]:border-red-500 dark:border-white/20"
          />
          <span
            id="root-dir-note"
            className={root.ok ? "text-zinc-500" : "text-red-700 dark:text-red-300"}
          >
            {root.ok ? (
              <>
                展開すると{" "}
                <code className="rounded bg-black/5 px-1 font-mono break-all dark:bg-white/10">
                  {root.path ? `${root.path}/${sampleName}` : sampleName}
                </code>{" "}
                のように置かれます。
              </>
            ) : (
              root.reason
            )}
          </span>
        </label>

        <label className="flex flex-col gap-1 text-sm">
          <span className="font-semibold">ZIP ファイル名(任意)</span>
          <span className="flex items-center gap-2">
            <input
              type="text"
              value={zipName}
              onChange={(event) => setZipName(event.target.value)}
              placeholder={defaultName}
              disabled={busy}
              className="h-10 min-w-0 flex-1 rounded-lg border border-black/15 bg-transparent px-3 outline-none focus:border-blue-500 dark:border-white/20"
            />
            <span className="text-zinc-500">.zip</span>
          </span>
        </label>

        <button
          type="button"
          onClick={handleCreate}
          disabled={busy || items.length === 0 || !root.ok}
          className="h-12 cursor-pointer rounded-full bg-foreground px-5 font-medium text-background transition-opacity hover:opacity-85 disabled:cursor-not-allowed disabled:opacity-40"
        >
          {progress !== null ? `作成中… ${progress}%` : "ZIP を作成してダウンロード"}
        </button>

        {progress !== null && (
          <div
            role="progressbar"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={progress}
            className="h-2 overflow-hidden rounded-full bg-black/10 dark:bg-white/15"
          >
            <div className="h-full bg-blue-500 transition-[width]" style={{ width: `${progress}%` }} />
          </div>
        )}
      </section>
    </div>
  );
}
