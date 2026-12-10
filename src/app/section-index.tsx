import type { Metadata } from "next";
import { getChildPaths } from "@/lib/routes";
import SectionIndexView, { type PageSummary } from "./section-index-view";

// 二つ下の階層（/CGH/submit-zip など）の各ページの metadata をビルド時に集める。
// page.tsx ごと読み込むとそのページの JS まで一覧ページに含まれてしまうため、
// metadata は各ページの meta.ts に分けて置き、そちらだけを読む。
// キーは "./CGH/submit-zip/meta.ts" の形になる。
const childMetadata = import.meta.glob<Metadata>("./*/*/meta.ts", {
  import: "metadata",
  eager: true,
});

function toText(value: Metadata["title"] | Metadata["description"]): string | undefined {
  if (value == null) return undefined;
  if (typeof value === "string") return value;
  return "absolute" in value ? value.absolute : value.default;
}

// トップより一つ下の階層（/CGH など）のページ用。
// どのセクションかは URL から判断するので、ページ側にセクション名を書く必要はない。
// ここではビルド時に「セクション → 配下のページ一覧」の対応表を作って渡すだけ。
export default function SectionIndex() {
  const pagesBySection: Record<string, PageSummary[]> = Object.fromEntries(
    getChildPaths("/").map((section) => [
      section,
      getChildPaths(section).map((path) => {
        const metadata = childMetadata[`.${path}/meta.ts`];
        return {
          path,
          title: toText(metadata?.title),
          description: toText(metadata?.description),
        };
      }),
    ]),
  );
  return <SectionIndexView pagesBySection={pagesBySection} />;
}
