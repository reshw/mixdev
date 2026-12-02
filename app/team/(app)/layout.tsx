import Link from "next/link";
import { ROLE_LABEL } from "@/lib/members";
import { requireMember } from "@/lib/teamSession";

export const metadata = { robots: { index: false, follow: false } };

export default async function TeamLayout({ children }: { children: React.ReactNode }) {
  const me = await requireMember();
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
            {me.role === "editor" && <Link href="/team/members">구성원</Link>}
            <Link href="/">웹진 ↗</Link>
            <span className="who">
              {me.name} · {ROLE_LABEL[me.role]} · <a href="/team/logout">로그아웃</a>
            </span>
          </nav>
        </div>
      </header>
      <main className="wrap">{children}</main>
    </div>
  );
}
