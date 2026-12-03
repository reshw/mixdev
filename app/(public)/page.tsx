import Link from "next/link";
import { ARTICLE_TYPE_LABEL, SCOPE_LABEL, USES, listPublished, type Article, type ArticleType, type PublicFilter, type Scope, type Use } from "@/lib/core";
import { FilterBar, UsePills, ZineShell, filterHref, filterTitle, isNew, isUpdated } from "@/components/Zine";

export const dynamic = "force-dynamic";

const PER_PAGE = 20;

function excerpt(a: Article, n = 160) {
  if (a.dek) return a.dek;
  return a.body_md
    .replace(/\[S-\d{6}\]/g, "")
    .replace(/[#>*_`\-\[\]()!|]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, n);
}



function parse(sp: Record<string, string | undefined>): PublicFilter {
  return {
    type: sp.type && sp.type in ARTICLE_TYPE_LABEL ? (sp.type as ArticleType) : undefined,
    scope: sp.scope && sp.scope in SCOPE_LABEL ? (sp.scope as Scope) : undefined,
    use: sp.use && (USES as readonly string[]).includes(sp.use) ? (sp.use as Use) : undefined,
    q: sp.q?.trim().slice(0, 50) || undefined,
  };
}


export default async function Home({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const f = parse(sp);
  const page = Math.max(1, Number(sp.page) || 1);
  const { rows, total } = await listPublished(f, page, PER_PAGE);
  const pages = Math.max(1, Math.ceil(total / PER_PAGE));
  const showFeature = page === 1 && !f.q && rows.length > 0;
  const feature = showFeature ? rows[0] : null;
  const list = showFeature ? rows.slice(1) : rows;

  const date = (iso: string | null) => (iso ?? "").slice(0, 10).replace(/-/g, ".");
  const kicker = (a: Article) => [ARTICLE_TYPE_LABEL[a.type], a.scope ? SCOPE_LABEL[a.scope] : null].filter(Boolean).join(" · ");

  return (
    <ZineShell>
      <div className="z-head">
        <div>
          <div className="eyebrow">복합사업팀 사례집</div>
          <h1>{filterTitle(f)}</h1>
        </div>
        <form action="/" className="z-search" role="search">
          <input type="search" name="q" defaultValue={f.q ?? ""} placeholder="제목 검색" aria-label="제목 검색" />
        </form>
      </div>

      <FilterBar active={f} />

      {rows.length === 0 && (
        <div className="z-empty">
          {total === 0 && !f.type && !f.scope && !f.use && !f.q ? "아직 발행된 글이 없습니다. 복합개발 시장조사와 국내외 사례조사가 곧 실립니다." : "조건에 맞는 글이 없습니다."}
        </div>
      )}

      {feature && (
        <Link href={`/articles/${feature.id}`} className="z-feature">
          <div className="z-thumb">
            {feature.cover_url && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={feature.cover_url} alt="" />
            )}
            {isNew(feature) && <span className="badge-new">NEW</span>}
          </div>
          <div className="z-feat-body">
            <span className="k">{kicker(feature)}</span>
            <b>{feature.title}</b>
            <p>{excerpt(feature, 220)}</p>
            <div className="z-meta">
              <UsePills uses={feature.uses} />
              <span>{date(feature.published_at)}</span>
            </div>
          </div>
        </Link>
      )}

      {list.length > 0 && (
        <div className="z-grid">
          {list.map((a) => (
            <Link key={a.id} href={`/articles/${a.id}`} className="z-card">
              <span className="k">
                {kicker(a)}
                {isNew(a) ? <span className="badge-new">NEW</span> : isUpdated(a) ? <span className="badge-upd">UPDATE</span> : null}
              </span>
              <b>{a.title}</b>
              <p>{excerpt(a, 120)}</p>
              <div className="z-meta">
                <UsePills uses={a.uses} />
                <span>{date(a.published_at)}</span>
              </div>
            </Link>
          ))}
        </div>
      )}

      {pages > 1 && (
        <nav className="z-pager" aria-label="페이지">
          {page > 1 ? <Link href={filterHref({ ...f, page: page - 1 })}>‹</Link> : <span>‹</span>}
          {Array.from({ length: pages }, (_, i) => i + 1)
            .filter((n) => Math.abs(n - page) <= 4)
            .map((n) =>
              n === page ? (
                <span key={n} className="cur" aria-current="page">
                  {n}
                </span>
              ) : (
                <Link key={n} href={filterHref({ ...f, page: n })}>
                  {n}
                </Link>
              ),
            )}
          {page < pages ? <Link href={filterHref({ ...f, page: page + 1 })}>›</Link> : <span>›</span>}
        </nav>
      )}
    </ZineShell>
  );
}
