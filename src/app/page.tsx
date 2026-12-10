import Link from "next/link";
import { getChildPaths } from "@/lib/routes";

export default function Home() {
  const paths = getChildPaths("/");

  return (
    <main className="flex flex-1 flex-col items-center justify-center px-6 text-center">
      <h1 className="text-4xl font-bold sm:text-6xl">Peakys Hot Tools</h1>
      <h3 className="mt-4 text-lg sm:text-2xl">
        小品ながら <strong className="font-bold">アツい</strong> Peakys のツールたち
      </h3>
      <p className="mt-8">
        静的 Web サイトなので、データのやり取りはローカルで完結します。
      </p>
      <p className="mt-8 text-base leading-relaxed sm:text-lg">
        注意: めっちゃバイブコーディングです。
        <br />
        ロジック面は割と真面目です。
      </p>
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
