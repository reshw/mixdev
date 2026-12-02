import Link from "next/link";
import { ARTICLE_TYPE_LABEL, listArticles, type Article, type ArticleType } from "@/lib/core";

export const dynamic = "force-dynamic";

function excerpt(a: Article, n = 140) {
  if (a.dek) return a.dek;
  return a.body_md
    .replace(/\[S-\d{6}\]/g, "")
    .replace(/[#>*_`\-\[\]()!|]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, n);
}

function date(a: Article) {
  return (a.published_at ?? a.updated_at).slice(0, 10).replace(/-/g, ".");
}

function Card({ a, big = false }: { a: Article; big?: boolean }) {
  return (
    <Link href={`/articles/${a.id}`} className={big ? "story story-big" : "story"}>
      {a.cover_url ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={a.cover_url} alt="" className="story-cover" loading={big ? "eager" : "lazy"} />
      ) : (
        <div className={`story-cover story-cover-blank t-${a.type}`}>
          <span>{ARTICLE_TYPE_LABEL[a.type]}</span>
        </div>
      )}
      <div className="story-body">
        <span className={`type-tag t-${a.type}`}>{ARTICLE_TYPE_LABEL[a.type]}</span>
        <h3>{a.title}</h3>
        <p>{excerpt(a, big ? 220 : 110)}</p>
        <span className="muted">{date(a)}</span>
      </div>
    </Link>
  );
}

export default async function Home({ searchParams }: { searchParams: Promise<{ type?: string }> }) {
  const { type } = await searchParams;
  const t = type && type in ARTICLE_TYPE_LABEL ? (type as ArticleType) : undefined;
  const rows = (await listArticles({ status: ["published"], type: t, limit: 60 })).sort((a, b) =>
    (b.published_at ?? "").localeCompare(a.published_at ?? ""),
  );
  const [cover, ...rest] = rows;

  return (
    <div style={{ marginBottom: 72 }}>
      {t && <h1 className="zine-section-title">{ARTICLE_TYPE_LABEL[t]}</h1>}
      {!cover ? (
        <div className="zine-empty">
          <p>아직 발행된 글이 없습니다.</p>
          <p className="muted">복합개발 시장조사와 국내외 사례조사가 곧 이곳에 실립니다.</p>
        </div>
      ) : (
        <>
          <Card a={cover} big />
          {rest.length > 0 && (
            <div className="story-grid">
              {rest.map((a) => (
                <Card key={a.id} a={a} />
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
}
