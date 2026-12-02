import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { ArticleBody } from "@/components/ArticleBody";
import {
  ARTICLE_STATUS_LABEL,
  ARTICLE_TYPE_LABEL,
  UserError,
  getArticle,
  memberNames,
  placesByCodes,
  setArticleStatus,
  sourcesByIds,
  type ArticleStatus,
} from "@/lib/core";
import { currentMember } from "@/lib/teamSession";

export const dynamic = "force-dynamic";

async function changeStatus(formData: FormData) {
  "use server";
  const id = Number(formData.get("id"));
  const status = String(formData.get("status")) as ArticleStatus;
  const m = await currentMember();
  if (!m) redirect(`/team/articles/${id}?err=${encodeURIComponent("개인 토큰으로 로그인해야 합니다.")}`);
  try {
    await setArticleStatus(m, "web", id, status);
  } catch (e) {
    const msg = e instanceof UserError ? e.message : "처리하지 못했습니다.";
    redirect(`/team/articles/${id}?err=${encodeURIComponent(msg)}`);
  }
  revalidatePath("/");
  revalidatePath(`/articles/${id}`);
  redirect(`/team/articles/${id}`);
}

export default async function TeamArticle({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ err?: string }>;
}) {
  const id = Number((await params).id);
  const { err } = await searchParams;
  const a = Number.isInteger(id) ? await getArticle(id) : null;
  if (!a) notFound();
  const [sources, places, names, me] = await Promise.all([
    sourcesByIds(a.source_ids),
    placesByCodes(a.place_codes),
    memberNames([...a.authors, a.published_by]),
    currentMember(),
  ]);
  const isEditor = me?.role === "editor";

  const actions: { status: ArticleStatus; label: string; primary?: boolean }[] = [];
  if (isEditor) {
    if (a.status !== "published") actions.push({ status: "published", label: "발행하기", primary: true });
    if (a.status === "published") actions.push({ status: "draft", label: "발행 내리기 (초안으로)" });
    if (a.status === "review") actions.push({ status: "draft", label: "초안으로 돌려보내기" });
  } else if (me && a.status === "draft") {
    actions.push({ status: "review", label: "검토 요청", primary: true });
  }

  return (
    <div className="two-col" style={{ marginBottom: 64 }}>
      <article className="article" style={{ margin: 0 }}>
        <header className="article-head">
          <span className={`type-tag t-${a.type}`}>{ARTICLE_TYPE_LABEL[a.type]}</span>
          <h1>{a.title}</h1>
          {a.dek && <p className="dek">{a.dek}</p>}
        </header>
        {a.cover_url && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={a.cover_url} alt="" className="article-cover" />
        )}
        <ArticleBody body={a.body_md} sources={sources} showCodes />
      </article>

      <aside>
        <div className="panel toc">
          <div className="eyebrow">#{a.id} · {ARTICLE_STATUS_LABEL[a.status]}</div>
          <p className="muted" style={{ margin: "8px 0" }}>
            rev {a.rev} · 수정 {a.updated_at.slice(0, 16).replace("T", " ")}
            <br />
            작성: {a.authors.map((x) => names.get(x) ?? "?").join(", ")}
            {a.published_at && (
              <>
                <br />
                발행: {a.published_at.slice(0, 10)} ({names.get(a.published_by ?? "") ?? "?"})
              </>
            )}
          </p>
          {a.status === "published" && (
            <p>
              <Link href={`/articles/${a.id}`}>공개 페이지 보기 ↗</Link>
            </p>
          )}
          {err && <div className="error">{err}</div>}
          {actions.map((act) => (
            <form key={act.status} action={changeStatus} style={{ marginTop: 8 }}>
              <input type="hidden" name="id" value={a.id} />
              <input type="hidden" name="status" value={act.status} />
              <button type="submit" className={act.primary ? "" : "secondary"} style={{ width: "100%" }}>
                {act.label}
              </button>
            </form>
          ))}
          {!me && <p className="muted">발행 · 검토 요청은 개인 토큰으로 로그인해야 할 수 있습니다.</p>}
          {me && !isEditor && a.status !== "draft" && <p className="muted">발행은 편집 권한자만 할 수 있습니다.</p>}
          {a.status === "published" && <p className="muted">발행된 글을 고치려면 먼저 발행을 내린 뒤 Claude 로 수정하세요.</p>}
          {places.length > 0 && (
            <>
              <div className="eyebrow" style={{ marginTop: 16 }}>관련 현장</div>
              {places.map((p) => (
                <Link key={p.code} href={`/team/p/${p.code}`}>
                  {p.code} {p.name}
                </Link>
              ))}
            </>
          )}
          <div style={{ marginTop: 16 }}>
            <Link href="/team/articles" className="muted">← 글 목록</Link>
          </div>
        </div>
      </aside>
    </div>
  );
}
