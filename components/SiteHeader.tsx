"use client";
// 사례집 · 작업실 공통 상단 바 — 그룹웨어 포털 상단(네이비 바 + 메뉴)처럼.
// 모바일에선 메뉴가 둘째 줄로 내려가 가로 스크롤된다.
import Link from "next/link";
import { usePathname } from "next/navigation";

type Me = { name: string; role: "viewer" | "contributor" | "editor" };
const ROLE: Record<Me["role"], string> = { viewer: "열람", contributor: "작성", editor: "편집" };

export function SiteHeader({ me }: { me: Me }) {
  const path = usePathname() ?? "/";
  const items = [
    { href: "/", label: "사례집", on: path === "/" || path.startsWith("/articles"), show: true },
    { href: "/team", label: "현장 위키", on: path === "/team" || path.startsWith("/team/p"), show: true },
    { href: "/team/articles", label: "글 관리", on: path.startsWith("/team/articles"), show: me.role !== "viewer" },
    { href: "/team/connect", label: "Claude 연결", on: path.startsWith("/team/connect"), show: true },
    { href: "/team/members", label: "구성원", on: path.startsWith("/team/members"), show: me.role === "editor" },
  ].filter((i) => i.show);

  return (
    <header className="gh">
      <div className="gh-in">
        <Link href="/" className="gh-brand">
          <span className="gh-logo">MX</span>
          <span className="gh-name">
            MIX Lab<small>복합개발 사례</small>
          </span>
        </Link>
        <nav className="gh-nav" aria-label="주 메뉴">
          {items.map((i) => (
            <Link key={i.href} href={i.href} className={i.on ? "on" : undefined} aria-current={i.on ? "page" : undefined}>
              {i.label}
            </Link>
          ))}
        </nav>
        <div className="gh-user">
          <span className="gh-who">
            {me.name}
            <small>{ROLE[me.role]}</small>
          </span>
          <a href="/team/logout" className="gh-out">
            로그아웃
          </a>
        </div>
      </div>
    </header>
  );
}
