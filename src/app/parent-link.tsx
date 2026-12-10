"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

// 現在のパスから一つ親のパスを求め、そこへ戻るボタンを表示する。トップ (/) では表示しない。
export default function ParentLink() {
  const pathname = usePathname();
  const segments = pathname.split("/").filter(Boolean);
  if (segments.length === 0) return null;

  const parent = `/${segments.slice(0, -1).join("/")}`;

  return (
    <nav className="px-6 pt-6">
      <Link
        href={parent}
        className="inline-flex items-center gap-1.5 rounded-md border border-current/20 px-3 py-1.5 text-sm hover:bg-current/5"
      >
        <span aria-hidden="true">←</span>
        {parent === "/" ? "トップ" : parent}
      </Link>
    </nav>
  );
}
