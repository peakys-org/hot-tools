import type { Metadata } from "next";
import SubmitZipForm from "./submit-zip-form";

export const metadata: Metadata = {
  title: "提出用 ZIP 作成",
  description: "ファイルやフォルダを選んで、提出用の ZIP ファイルを作成します。",
};

export default function SubmitZipPage() {
  return (
    <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col gap-6 px-6 py-12">
      <header className="flex flex-col gap-2">
        <h1 className="text-2xl font-semibold tracking-tight">提出用 ZIP 作成</h1>
        <p className="text-sm text-zinc-600 dark:text-zinc-400">
          ファイルやフォルダを選んで、1 つの ZIP ファイルにまとめてダウンロードします。
          処理はすべてブラウザの中で行い、ファイルはどこにも送信されません。
        </p>
      </header>
      <SubmitZipForm />
    </main>
  );
}
