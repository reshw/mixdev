import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { cache } from "react";
import { ArticleBody } from "@/components/ArticleBody";
import { UsePills, ZineShell, filterHref, isUpdated } from "@/components/Zine";
import { ARTICLE_TYPE_LABEL, SCOPE_LABEL, getArticle, sourcesByIds } from "@/lib/core";

export const dynamic = "force-dynamic";

// generateMetadata 와 페이지가 같은 글을 두 번 읽지 않게 요청 단위로 묶는다
const load = cache(async (idParam: string) => {
  const id = Number(idParam);
  if (!Number.isInteger(id) || id <= 0) return null;
  const a = await getArticle(id);
  return a && a.status === "published" ? a : null;
});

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
  const date = (iso: string | null) => (iso ?? "").slice(0, 10).replace(/-/g, ".");

  return (
    <ZineShell>
      <div className="z-crumbbar">
        <span className="z-crumb">
          <Link href={filterHref({ type: a.type })}>{ARTICLE_TYPE_LABEL[a.type]}</Link>
          {a.scope && (
            <>
              {" › "}
              <Link href={filterHref({ scope: a.scope })}>{SCOPE_LABEL[a.scope]}</Link>
            </>
          )}
        </span>
        <Link href="/" className="z-back">
          목록
        </Link>
      </div>

      <article className="article">
        <header className="article-head">
          <h1>{a.title}</h1>
          {a.dek && <p className="dek">{a.dek}</p>}
          <div className="byline">
            <span>복합사업팀</span>
            <span className="d">발행 {date(a.published_at)}</span>
            {isUpdated(a) && <span className="d">갱신 {date(a.updated_at)}</span>}
            <UsePills uses={a.uses} />
          </div>
        </header>
        {a.cover_url && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={a.cover_url} alt="" className="article-cover" />
        )}
        <ArticleBody body={a.body_md} sources={sources} toc />
      </article>
    </ZineShell>
  );
}
