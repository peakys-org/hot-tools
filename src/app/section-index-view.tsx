"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

export type PageSummary = {
  path: string;
  title?: string;
  description?: string;
};

export default function SectionIndexView({
  pagesBySection,
}: {
  pagesBySection: Record<string, PageSummary[]>;
}) {
  // 例: "/CGH/" → section = "/CGH", name = "CGH"
  const name = usePathname().split("/").filter(Boolean)[0] ?? "";
  const section = `/${name}`;
  const pages = pagesBySection[section] ?? [];

  return (
    <main className="flex flex-1 flex-col items-center justify-center px-6 text-center">
      <title>{name}</title>
      <h1 className="text-4xl font-bold sm:text-6xl">{name}</h1>
      <ul className="mt-12 flex w-full max-w-xl flex-col gap-4">
        {pages.map((page) => (
          <li key={page.path}>
            {/* カード全体をリンクにして、どこを押しても遷移できるようにする */}
            <Link
              href={page.path}
              className="group flex items-center gap-4 rounded-xl border border-current/15 px-6 py-5 text-left transition-colors hover:border-current/40 hover:bg-current/5"
            >
              <div className="flex min-w-0 flex-1 flex-col gap-1.5">
                <span className="font-mono text-sm opacity-60">{page.path}</span>
                {page.title && (
                  <span className="text-xl font-bold sm:text-2xl">{page.title}</span>
                )}
                {page.description && (
                  <span className="text-base leading-relaxed opacity-75">
                    {page.description}
                  </span>
                )}
              </div>
              <span
                aria-hidden="true"
                className="text-xl opacity-40 transition-transform group-hover:translate-x-1 group-hover:opacity-80"
              >
                →
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </main>
  );
}
