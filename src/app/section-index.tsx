import { getChildPaths } from "@/lib/routes";
import SectionIndexView from "./section-index-view";

// トップより一つ下の階層（/CGH など）のページ用。
// どのセクションかは URL から判断するので、ページ側にセクション名を書く必要はない。
// ここではビルド時に「セクション → 配下のパス」の対応表を作って渡すだけ。
export default function SectionIndex() {
  const children = Object.fromEntries(
    getChildPaths("/").map((section) => [section, getChildPaths(section)]),
  );
  return <SectionIndexView childrenBySection={children} />;
}
