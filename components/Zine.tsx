// 공개 웹진 틀 — design/color-guide.html "05 · PREVIEW" (그룹웨어 메일함 틀: 레일 · 메뉴 · 목록)
import Link from "next/link";
import {
  ARTICLE_TYPE_LABEL,
  SCOPE_LABEL,
  USES,
  USE_LABEL,
  publishedCounts,
  type Article,
  type ArticleType,
  type PublicFilter,
  type Use,
} from "@/lib/core";

export function filterHref(f: PublicFilter & { page?: number }) {
  const p = new URLSearchParams();
  if (f.type) p.set("type", f.type);
  if (f.scope) p.set("scope", f.scope);
  if (f.use) p.set("use", f.use);
  if (f.q) p.set("q", f.q);
  if (f.page && f.page > 1) p.set("page", String(f.page));
  const s = p.toString();
  return s ? `/?${s}` : "/";
}

export function filterTitle(f: PublicFilter) {
  if (f.q) return `“${f.q}” 검색 결과`;
  if (f.type) return ARTICLE_TYPE_LABEL[f.type];
  if (f.scope) return `${SCOPE_LABEL[f.scope]} 글`;
  if (f.use) return `용도 · ${USE_LABEL[f.use]}`;
  return "전체 글";
}

const same = (a: PublicFilter, b: PublicFilter) => a.type === b.type && a.scope === b.scope && a.use === b.use && !a.q && !b.q;

export function UsePills({ uses }: { uses: Use[] }) {
  if (!uses.length) return null;
  return (
    <span className="pills">
      {uses.map((u) => (
        <span key={u} className={`pill use-${u}`}>
          {USE_LABEL[u]}
        </span>
      ))}
    </span>
  );
}

export function isNew(a: Pick<Article, "published_at">) {
  return !!a.published_at && Date.now() - Date.parse(a.published_at) < 7 * 86400_000;
}
export function isUpdated(a: Pick<Article, "published_at" | "updated_at">) {
  return !!a.published_at && Date.parse(a.updated_at) - Date.parse(a.published_at) > 86400_000;
}

export function titlePrefix(a: Pick<Article, "type" | "scope">) {
  if (a.type === "case") return a.scope ? SCOPE_LABEL[a.scope] : "사례";
  return { market: "리포트", field: "현장", brief: "브리프" }[a.type as Exclude<ArticleType, "case">];
}

function RailIcon({ d }: { d: string }) {
  return (
    <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={d} />
    </svg>
  );
}

export async function ZineShell({ active, children }: { active: PublicFilter | null; children: React.ReactNode }) {
  const c = await publishedCounts();
  const cur = (f: PublicFilter) => (active && same(active, f) ? "cur" : undefined);
  const Item = ({ f, label, n, sub }: { f: PublicFilter; label: string; n?: number; sub?: boolean }) => (
    <Link href={filterHref(f)} className={[sub ? "sub" : "", cur(f) ?? ""].join(" ").trim() || undefined}>
      {label} {n ? <small>{n}</small> : null}
    </Link>
  );

  return (
    <div className="z-app">
      <div className="z-rail">
        <Link href="/" className="z-logo" aria-label="웹진 첫 화면">
          MX
        </Link>
        <Link href="/" className="z-rail-btn on" title="웹진">
          <RailIcon d="M4 5h11a3 3 0 0 1 3 3v11H7a3 3 0 0 1-3-3zM18 8h2v11a2 2 0 0 1-2 2M8 9h6M8 13h6" />
        </Link>
        <Link href="/team" className="z-rail-btn" title="팀 작업실">
          <RailIcon d="M6 11V8a6 6 0 0 1 12 0v3M5 11h14v10H5zM12 15v2" />
        </Link>
      </div>

      <nav className="z-lnb" aria-label="웹진 메뉴">
        <Link href="/" className="z-lnb-title">
          사례웹진
        </Link>
        <span className="z-lnb-sub">복합사업팀 · 시장조사 · 사례조사</span>
        <Link href="/team" className="z-btn">
          팀 작업실
        </Link>
        <div className="z-tree">
          <Item f={{}} label="전체 글" n={c.all} />
          <Item f={{ scope: "domestic" }} label="국내" n={c.scope.domestic} sub />
          <Item f={{ scope: "overseas" }} label="해외" n={c.scope.overseas} sub />
          <span className="z-tree-head">용도별</span>
          {USES.map((u) => (
            <Item key={u} f={{ use: u }} label={USE_LABEL[u]} n={c.use[u]} sub />
          ))}
          <span className="z-tree-head">유형별</span>
          {(Object.keys(ARTICLE_TYPE_LABEL) as ArticleType[]).map((t) => (
            <Item key={t} f={{ type: t }} label={ARTICLE_TYPE_LABEL[t]} n={c.type[t]} sub />
          ))}
        </div>
      </nav>

      <main className="z-main">{children}</main>
    </div>
  );
}
