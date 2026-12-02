import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  metadataBase: new URL(process.env.PUBLIC_SITE_URL ?? "https://mixdev.vercel.app"),
  title: { default: "사례웹진 — 복합사업팀", template: "%s · 사례웹진" },
  description: "복합개발 시장조사와 국내외 사례조사를 정리하는 리서치 웹진",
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
