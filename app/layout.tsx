import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  metadataBase: new URL(process.env.PUBLIC_SITE_URL ?? "https://mixdev.vercel.app"),
  title: { default: "MIX Lab 위키 — 복합사업팀", template: "%s · MIX Lab 위키" },
  description: "복합개발 사례조사 · 시장조사 · 분석현장을 함께 쌓는 사내 위키",
  // 사내 전용
  robots: { index: false, follow: false },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ko">
      <head>
        {/* Pretendard — 국내 웹 표준처럼 쓰이는 한글 서체. 쓰는 글자만 받는 동적 분할판 */}
        <link rel="preconnect" href="https://cdn.jsdelivr.net" crossOrigin="" />
        <link
          rel="stylesheet"
          href="https://cdn.jsdelivr.net/gh/orioncactus/pretendard@v1.3.9/dist/web/variable/pretendardvariable-dynamic-subset.min.css"
        />
      </head>
      <body>{children}</body>
    </html>
  );
}
