import { readdirSync } from "node:fs";
import { join } from "node:path";

// src/app 配下の指定パス直下にあるディレクトリ（= 一つ下の階層のパス）をビルド時に列挙する。
// プライベートフォルダ (_x)、ルートグループ ((x))、パラレルルート (@x)、動的セグメント ([x]) は
// URL のパスとしてそのまま存在しないため除外する。
export function getChildPaths(parentPath: string = "/"): string[] {
  const segments = parentPath.split("/").filter(Boolean);
  const dir = join(process.cwd(), "src", "app", ...segments);
  return readdirSync(dir, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .filter((name) => !/^[_(@[]/.test(name))
    .sort()
    .map((name) => `/${[...segments, name].join("/")}`);
}
