import Link from "next/link";
import { ARTICLE_TYPE_LABEL, type ArticleType } from "@/lib/core";

export default function PublicLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <header className="zine-head">
        <div className="wrap zine-head-row">
          <Link href="/" className="zine-brand">
            MIX Lab
          </Link>
          <span className="zine-sub">복합사업팀 리서치 웹진</span>
        </div>
        <nav className="wrap zine-nav">
          <Link href="/">전체</Link>
          {(Object.keys(ARTICLE_TYPE_LABEL) as ArticleType[]).map((t) => (
            <Link key={t} href={`/?type=${t}`}>
              {ARTICLE_TYPE_LABEL[t]}
            </Link>
          ))}
        </nav>
      </header>
      <main className="wrap">{children}</main>
      <footer className="zine-foot">
        <div className="wrap">
          <span>MIX Lab · 복합사업팀</span>
          <Link href="/team">팀 작업실</Link>
        </div>
      </footer>
    </>
  );
}
