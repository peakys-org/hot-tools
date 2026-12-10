"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

export default function SectionIndexView({
  childrenBySection,
}: {
  childrenBySection: Record<string, string[]>;
}) {
  // 例: "/CGH/" → section = "/CGH", name = "CGH"
  const name = usePathname().split("/").filter(Boolean)[0] ?? "";
  const section = `/${name}`;
  const paths = childrenBySection[section] ?? [];

  return (
    <main className="flex flex-1 flex-col items-center justify-center px-6 text-center">
      <title>{name}</title>
      <h1 className="text-4xl font-bold sm:text-6xl">{name}</h1>
      <ul className="mt-12 text-xl sm:text-2xl">
        {paths.map((path) => (
          <li key={path}>
            <Link href={path} className="underline">
              {path}
            </Link>
          </li>
        ))}
      </ul>
    </main>
  );
}
