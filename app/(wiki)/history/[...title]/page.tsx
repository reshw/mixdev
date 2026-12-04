import type { Metadata } from "next";
import Link from "next/link";
import { revalidatePath } from "next/cache";
import { notFound, redirect } from "next/navigation";
import { DocHead } from "@/components/DocHead";
import { UserError } from "@/lib/core";
import { requireMember } from "@/lib/teamSession";
import { getDocByTitle, listRevs, memberNames, revertDoc, viaLabel } from "@/lib/wiki";
import { docPath, kst, titleFromParams } from "@/lib/wikiText";

export const dynamic = "force-dynamic";

type Props = { params: Promise<{ title: string[] }>; searchParams: Promise<{ error?: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  return { title: `${titleFromParams((await params).title)} (역사)` };
}

async function revert(fd: FormData) {
  "use server";
  const me = await requireMember();
  const title = String(fd.get("title"));
  const rev = Number(fd.get("rev"));
  try {
    await revertDoc(me, "web", title, rev);
  } catch (e) {
    if (e instanceof UserError) redirect(`${docPath(title, "/history")}?error=${encodeURIComponent(e.message)}`);
    throw e;
  }
  revalidatePath(docPath(title));
  redirect(docPath(title, "/history"));
}

export default async function HistoryPage({ params, searchParams }: Props) {
  const me = await requireMember();
  const title = titleFromParams((await params).title);
  const { error } = await searchParams;
  const doc = await getDocByTitle(title);
  if (!doc) notFound();
  const revs = await listRevs(doc.id);
  const names = await memberNames(revs.map((r) => r.editor_id));
  const canEdit = me.role !== "viewer";

  return (
    <article className="wk-doc">
      <DocHead title={title} tab="history" canEdit={canEdit} />
      {error && <p className="error">{error}</p>}
      <ul className="wk-hist">
        {revs.map((r) => {
          const via = viaLabel(r.via);
          return (
            <li key={r.rev}>
              <span className="t">{kst(r.created_at)}</span>
              <span className="acts">
                (<Link href={`${docPath(title)}?rev=${r.rev}`}>보기</Link>
                {r.rev > 1 && (
                  <>
                    {" | "}
                    <Link href={`${docPath(title, "/diff")}?rev=${r.rev}`}>비교</Link>
                  </>
                )}
                {canEdit && r.rev !== doc.rev && (
                  <>
                    {" | "}
                    <form action={revert} className="inline">
                      <input type="hidden" name="title" value={title} />
                      <input type="hidden" name="rev" value={r.rev} />
                      <button type="submit" className="linklike">
                        이 판으로 되돌리기
                      </button>
                    </form>
                  </>
                )}
                )
              </span>
              <b className="r">r{r.rev}</b>
              <span className={r.delta >= 0 ? "d plus" : "d minus"}>
                ({r.delta >= 0 ? "+" : ""}
                {r.delta})
              </span>
              <span className="who">
                {names.get(r.editor_id ?? "") ?? "?"}
                {via && <span className="via"> · {via}</span>}
              </span>
              {r.summary && <span className="sum">({r.summary})</span>}
            </li>
          );
        })}
      </ul>
      <p className="muted">
        &lsquo;{"Claude"}&rsquo; 표시는 그 사람이 시켜 Claude 가 MCP 로 고친 판입니다.
      </p>
    </article>
  );
}
