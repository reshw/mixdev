import Link from "next/link";
import { currentSession } from "@/lib/teamSession";

export const metadata = { robots: { index: false, follow: false } };

export default async function TeamLayout({ children }: { children: React.ReactNode }) {
  const s = await currentSession();
  return (
    <div className="team">
      <header className="masthead">
        <div className="wrap masthead-row">
          <Link href="/team" className="brand">
            MIX Lab
          </Link>
          <span className="brand-sub">팀 작업실</span>
          <nav>
            <Link href="/team">현장</Link>
            <Link href="/team/articles">글</Link>
            <Link href="/team/connect">커넥터 연결</Link>
            <Link href="/">공개 웹진 ↗</Link>
            {s && (
              <span className="who">
                {s.n}
                {s.m ? ` · ${s.r}` : " · 열람"} · <a href="/team/logout">로그아웃</a>
              </span>
            )}
          </nav>
        </div>
      </header>
      <main className="wrap">{children}</main>
    </div>
  );
}
