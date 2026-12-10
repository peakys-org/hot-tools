import type { Metadata } from "next";

// 親ページ（/CGH）の一覧にも表示されるため、page.tsx から分けて置いている
export const metadata: Metadata = {
  title: "提出用 ZIP 作成",
  description: "ファイルやフォルダを選んで、提出用の ZIP ファイルを作成します。",
};
