/**
 * 「展開先のフォルダ」の入力値を localStorage に保存し、再読み込み後も残す。
 * useSyncExternalStore から使う。
 */

/** github.io のドメインは同じアカウントの他のページと共有するため、固有の接頭辞を付ける */
const STORAGE_KEY = "hot-tools:CGH/submit-zip:rootDir";

/** まだ何も保存されていないときに使う値 */
export const INITIAL_ROOT_DIR = "Work/Shots/ep06/s000/";

/** 読み込んだ値。null はまだ localStorage を読んでいないことを表す */
let cached: string | null = null;
const listeners = new Set<() => void>();

function notify() {
  for (const listener of listeners) listener();
}

function handleStorage(event: StorageEvent) {
  // ほかのタブで変更または全削除されたら読み直す
  if (event.key === STORAGE_KEY || event.key === null) {
    cached = null;
    notify();
  }
}

export function subscribeRootDir(onChange: () => void): () => void {
  listeners.add(onChange);
  if (listeners.size === 1) window.addEventListener("storage", handleStorage);
  return () => {
    listeners.delete(onChange);
    if (listeners.size === 0) window.removeEventListener("storage", handleStorage);
  };
}

export function readRootDir(): string {
  if (cached === null) {
    try {
      cached = localStorage.getItem(STORAGE_KEY) ?? INITIAL_ROOT_DIR;
    } catch {
      // localStorage が使えない環境では、保存せずにこのページの間だけ保持する
      cached = INITIAL_ROOT_DIR;
    }
  }
  return cached;
}

/** サーバーでの事前描画とハイドレーションでは、保存値を読まずに初期値として扱う */
export function readRootDirOnServer(): string {
  return INITIAL_ROOT_DIR;
}

export function writeRootDir(value: string): void {
  cached = value;
  try {
    // 空欄も「空にした」という選択として保存し、初期値に戻らないようにする
    localStorage.setItem(STORAGE_KEY, value);
  } catch {
    // 保存できなくても、入力中の値は cached に残るので操作は続けられる
  }
  notify();
}
