import Link from "next/link";
import { ARTICLE_TYPE_LABEL, SCOPE_LABEL, USES, listPublished, type Article, type ArticleType, type PublicFilter, type Scope, type Use } from "@/lib/core";
import { UsePills, ZineShell, filterHref, filterTitle, isNew, isUpdated, titlePrefix } from "@/components/Zine";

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

function groupLabel(iso: string | null) {
  if (!iso) return "기타";
  const d = new Date(iso);
  const now = new Date();
  if (now.getTime() - d.getTime() < 7 * 86400_000) return "이번 주";
  const ym = (x: Date) => x.getFullYear() * 12 + x.getMonth();
  if (ym(d) === ym(now)) return "이번 달";
  if (ym(d) === ym(now) - 1) return "지난달";
  return `${d.getFullYear()}년 ${d.getMonth() + 1}월`;
}

function mmdd(iso: string | null) {
  return iso ? iso.slice(5, 10) : "";
}

function parse(sp: Record<string, string | undefined>): PublicFilter {
  return {
    type: sp.type && sp.type in ARTICLE_TYPE_LABEL ? (sp.type as ArticleType) : undefined,
    scope: sp.scope && sp.scope in SCOPE_LABEL ? (sp.scope as Scope) : undefined,
    use: sp.use && (USES as readonly string[]).includes(sp.use) ? (sp.use as Use) : undefined,
    q: sp.q?.trim().slice(0, 50) || undefined,
  };
}

const TOOLS: { label: string; f: PublicFilter }[] = [
  { label: "최신순", f: {} },
  { label: "국내", f: { scope: "domestic" } },
  { label: "해외", f: { scope: "overseas" } },
  { label: "주거", f: { use: "res" } },
  { label: "오피스", f: { use: "off" } },
  { label: "리테일", f: { use: "ret" } },
  { label: "호텔", f: { use: "htl" } },
];

export default async function Home({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const f = parse(sp);
  const page = Math.max(1, Number(sp.page) || 1);
  const { rows, total } = await listPublished(f, page, PER_PAGE);
  const pages = Math.max(1, Math.ceil(total / PER_PAGE));
  const showFeature = page === 1 && !f.q && rows.length > 0;
  const feature = showFeature ? rows[0] : null;
  const list = showFeature ? rows.slice(1) : rows;

  const groups: { label: string; items: Article[] }[] = [];
  for (const a of list) {
    const g = groupLabel(a.published_at);
    if (groups.at(-1)?.label !== g) groups.push({ label: g, items: [] });
    groups.at(-1)!.items.push(a);
  }
  const toolOn = (t: PublicFilter) => t.scope === f.scope && t.use === f.use && !f.type && !f.q;

  return (
    <ZineShell active={f}>
      <div className="z-title">
        <h1>{filterTitle(f)}</h1>
        <form action="/" className="z-search" role="search">
          <input type="search" name="q" defaultValue={f.q ?? ""} placeholder="제목 검색" aria-label="제목 검색" />
        </form>
      </div>

      <div className="z-tools">
        {TOOLS.map((t) => (
          <Link key={t.label} href={filterHref(t.f)} className={toolOn(t.f) ? "on" : undefined}>
            {t.label}
          </Link>
        ))}
      </div>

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
            <span className="k">
              커버 · {ARTICLE_TYPE_LABEL[feature.type]}
              {feature.scope ? ` · ${SCOPE_LABEL[feature.scope]}` : ""} · {feature.published_at?.slice(0, 10).replace(/-/g, ".")}
            </span>
            <b>{feature.title}</b>
            <p>{excerpt(feature, 220)}</p>
            <UsePills uses={feature.uses} />
          </div>
        </Link>
      )}

      {groups.map((g) => (
        <section key={g.label}>
          <div className="z-group">{g.label}</div>
          <div className="z-list">
            {g.items.map((a) => {
              const fresh = isNew(a);
              return (
                <Link key={a.id} href={`/articles/${a.id}`} className={fresh ? "z-row unread" : "z-row"}>
                  <span className="who">복합사업팀</span>
                  <span className="ttl">
                    {fresh ? <span className="badge-new">NEW</span> : isUpdated(a) ? <span className="badge-upd">UPDATE</span> : null}
                    <span className="t">
                      [{titlePrefix(a)}] {a.title}
                    </span>
                  </span>
                  <UsePills uses={a.uses} />
                  <span className="d">{mmdd(a.published_at)}</span>
                </Link>
              );
            })}
          </div>
        </section>
      ))}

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
