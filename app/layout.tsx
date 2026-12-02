import type { Metadata } from "next";
import Link from "next/link";
import "./globals.css";

export const metadata: Metadata = {
  title: "MIX Lab — 복합사업팀 리서치",
  description: "시장조사 · 사례조사를 같이 쌓는 웹진",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ko">
      <head>
        <link rel="stylesheet" href="https://cdn.jsdelivr.net/gh/orioncactus/pretendard@v1.3.9/dist/web/variable/pretendardvariable-dynamic-subset.min.css" />
      </head>
      <body>
        <header className="masthead">
          <div className="wrap masthead-row">
            <Link href="/" className="brand">MIX Lab</Link>
            <span className="brand-sub">복합사업팀 리서치</span>
            <nav>
              <Link href="/">현장</Link>
              <Link href="/connect">커넥터 연결</Link>
            </nav>
          </div>
        </header>
        <main className="wrap">{children}</main>
      </body>
    </html>
  );
}
