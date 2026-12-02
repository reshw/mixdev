import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArticleBody } from "@/components/ArticleBody";
import { ARTICLE_TYPE_LABEL, getArticle, sourcesByIds } from "@/lib/core";

export const dynamic = "force-dynamic";

async function load(idParam: string) {
  const id = Number(idParam);
  if (!Number.isInteger(id) || id <= 0) return null;
  const a = await getArticle(id);
  return a && a.status === "published" ? a : null;
}

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const a = await load((await params).id);
  if (!a) return { title: "글을 찾을 수 없습니다" };
  return {
    title: a.title,
    description: a.dek ?? undefined,
    openGraph: { title: a.title, description: a.dek ?? undefined, images: a.cover_url ? [a.cover_url] : undefined, type: "article" },
  };
}

export default async function ArticlePage({ params }: { params: Promise<{ id: string }> }) {
  const a = await load((await params).id);
  if (!a) notFound();
  const sources = await sourcesByIds(a.source_ids);

  return (
    <article className="article">
      <header className="article-head">
        <Link href={`/?type=${a.type}`} className={`type-tag t-${a.type}`}>
          {ARTICLE_TYPE_LABEL[a.type]}
        </Link>
        <h1>{a.title}</h1>
        {a.dek && <p className="dek">{a.dek}</p>}
        <div className="byline">
          복합사업팀 · {(a.published_at ?? a.updated_at).slice(0, 10).replace(/-/g, ".")}
        </div>
      </header>
      {a.cover_url && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={a.cover_url} alt="" className="article-cover" />
      )}
      <ArticleBody body={a.body_md} sources={sources} />
      <div className="article-foot">
        <Link href="/">← 웹진 첫 화면</Link>
      </div>
    </article>
  );
}
