// 사례집 화면 조각 — 그룹웨어 포털 톤(design/color-guide.html 토큰), 모바일 우선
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

/** 사례집 본문 틀 — 상단 바는 레이아웃(SiteHeader)이 그린다. */
export function ZineShell({ children }: { active?: PublicFilter | null; children: React.ReactNode }) {
  return <main className="z-main">{children}</main>;
}

/** 필터 칩 — 지역 · 용도 · 유형. 모바일에선 한 줄 가로 스크롤. */
export async function FilterBar({ active }: { active: PublicFilter }) {
  const c = await publishedCounts();
  const on = (f: PublicFilter) => same(active, f);
  const Chip = ({ f, label, n }: { f: PublicFilter; label: string; n?: number }) => (
    <Link href={filterHref(f)} className={on(f) ? "fchip on" : "fchip"} aria-current={on(f) ? "page" : undefined}>
      {label}
      {n ? <small>{n}</small> : null}
    </Link>
  );
  return (
    <nav className="z-chips" aria-label="글 분류">
      <div className="z-chip-group">
        <Chip f={{}} label="전체" n={c.all} />
        <Chip f={{ scope: "domestic" }} label="국내" n={c.scope.domestic} />
        <Chip f={{ scope: "overseas" }} label="해외" n={c.scope.overseas} />
      </div>
      <div className="z-chip-group">
        {(Object.keys(ARTICLE_TYPE_LABEL) as ArticleType[]).map((t) => (
          <Chip key={t} f={{ type: t }} label={ARTICLE_TYPE_LABEL[t]} n={c.type[t]} />
        ))}
      </div>
      <div className="z-chip-group">
        {USES.map((u) => (
          <Chip key={u} f={{ use: u }} label={USE_LABEL[u]} n={c.use[u]} />
        ))}
      </div>
    </nav>
  );
}
