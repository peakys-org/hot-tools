import type { NextConfig } from "next";

// GitHub Pages ではリポジトリ名のサブパス (/hot-tools) で配信されるため、
// CI から NEXT_PUBLIC_BASE_PATH を受け取って basePath に設定する。ローカルでは空。
const basePath = process.env.NEXT_PUBLIC_BASE_PATH ?? "";

const nextConfig: NextConfig = {
  /* config options here */
  output: "export",
  basePath,
  images: {
    unoptimized: true,
  },
  // cacheComponents / partialPrefetching は output: "export" と併用できないため無効
  // (https://nextjs.org/docs/app/guides/static-exports#with-cache-components)
  reactCompiler: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
