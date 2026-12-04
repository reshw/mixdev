"use client";
// 위키 상단 바 — 그룹웨어 포털 톤(네이비 바) + 문서 검색.
// 모바일에선 메뉴 · 검색이 둘째 줄로 내려간다.
import Link from "next/link";
import { usePathname } from "next/navigation";

type Me = { name: string; role: "viewer" | "contributor" | "editor" };
const ROLE: Record<Me["role"], string> = { viewer: "열람", contributor: "편집", editor: "관리" };

export function SiteHeader({ me }: { me: Me }) {
  const path = usePathname() ?? "/";
  const items = [
    { href: "/", label: "대문", on: path === "/", show: true },
    { href: "/recent", label: "최근 변경", on: path.startsWith("/recent"), show: true },
    { href: "/new", label: "새 문서", on: path.startsWith("/new"), show: me.role !== "viewer" },
    { href: "/team/connect", label: "Claude 연결", on: path.startsWith("/team/connect"), show: true },
    { href: "/team/members", label: "구성원", on: path.startsWith("/team/members"), show: me.role === "editor" },
  ].filter((i) => i.show);

  return (
    <header className="gh">
      <div className="gh-in">
        <Link href="/" className="gh-brand">
          <span className="gh-logo">MX</span>
          <span className="gh-name">
            MIX Lab<small>복합개발 위키</small>
          </span>
        </Link>
        <nav className="gh-nav" aria-label="주 메뉴">
          {items.map((i) => (
            <Link key={i.href} href={i.href} className={i.on ? "on" : undefined} aria-current={i.on ? "page" : undefined}>
              {i.label}
            </Link>
          ))}
        </nav>
        <form action="/search" className="gh-search" role="search">
          <input name="q" placeholder="문서 · 코드 검색" aria-label="문서 검색" autoComplete="off" />
        </form>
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
