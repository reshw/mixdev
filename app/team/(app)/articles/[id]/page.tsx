import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { ArticleBody } from "@/components/ArticleBody";
import {
  ARTICLE_STATUS_LABEL,
  ARTICLE_TYPE_LABEL,
  FLOW_LABEL,
  NOTE_LABEL,
  UserError,
  addArticleNote,
  allowedActions,
  articleFlow,
  canEdit,
  getArticle,
  listArticleNotes,
  listArticleRevs,
  memberNames,
  placesByCodes,
  sourcesByIds,
  type FlowAction,
} from "@/lib/core";
import { requireMember } from "@/lib/teamSession";

export const dynamic = "force-dynamic";

function back(id: number, err?: string): never {
  redirect(`/team/articles/${id}${err ? `?err=${encodeURIComponent(err)}` : ""}`);
}

async function flow(fd: FormData) {
  "use server";
  const me = await requireMember();
  const id = Number(fd.get("id"));
  try {
    await articleFlow(me, "web", id, String(fd.get("action")) as FlowAction, String(fd.get("memo") ?? ""));
  } catch (e) {
    back(id, e instanceof UserError ? e.message : "처리하지 못했습니다.");
  }
  revalidatePath("/");
  revalidatePath(`/articles/${id}`);
  back(id);
}

async function note(fd: FormData) {
  "use server";
  const me = await requireMember();
  const id = Number(fd.get("id"));
  try {
    await addArticleNote(me, id, String(fd.get("body") ?? ""));
  } catch (e) {
    back(id, e instanceof UserError ? e.message : "메모를 남기지 못했습니다.");
  }
  back(id);
}

const when = (iso: string) => iso.slice(0, 16).replace("T", " ");

// 각 동작의 안내 · 메모 필요 여부
const ACTION_UI: Record<FlowAction, { hint: string; memo?: "required" | "optional"; primary?: boolean }> = {
  submit: { hint: "에디터에게 넘깁니다. 넘긴 뒤에는 에디터만 고칠 수 있습니다.", memo: "optional", primary: true },
  withdraw: { hint: "검토를 취소하고 초안으로 되돌립니다." },
  request_changes: { hint: "작성자에게 돌려보냅니다. 무엇을 고칠지 적어 주세요.", memo: "required" },
  publish: { hint: "사례집에 바로 나갑니다.", primary: true },
  unpublish: { hint: "사례집에서 내리고 초안으로 돌립니다." },
};

export default async function TeamArticle({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ err?: string; saved?: string }> }) {
  const me = await requireMember();
  const id = Number((await params).id);
  const { err, saved } = await searchParams;
  const a = Number.isInteger(id) ? await getArticle(id) : null;
  if (!a) notFound();
  const [sources, places, notes, revs] = await Promise.all([sourcesByIds(a.source_ids), placesByCodes(a.place_codes), listArticleNotes(id), listArticleRevs(id)]);
  const names = await memberNames([...a.authors, ...a.editors, a.published_by, ...notes.map((n) => n.author_id), ...revs.map((r) => r.editor_id)]);
  const who = (x: string | null) => names.get(x ?? "") ?? "?";
  const actions = allowedActions(me, a);
  const editable = canEdit(me, a);
  const lastRequest = a.status === "draft" ? [...notes].reverse().find((n) => n.kind === "request_changes" || n.kind === "submit") : undefined;

  return (
    <div className="two-col" style={{ marginBottom: 64 }}>
      <article className="article" style={{ margin: 0 }}>
        {lastRequest?.kind === "request_changes" && (
          <div className="flow-alert">
            <b>에디터 수정 요청</b> · {who(lastRequest.author_id)} · {when(lastRequest.created_at)}
            <p>{lastRequest.body}</p>
          </div>
        )}
        {saved && <div className="flow-ok">저장했습니다 (rev {a.rev}).</div>}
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

      <aside className="flow-side">
        <div className="panel">
          <div className={`flow-status s-${a.status}`}>{ARTICLE_STATUS_LABEL[a.status]}</div>
          <dl className="flow-people">
            <dt>작성</dt>
            <dd>{a.authors.map(who).join(", ") || "-"}</dd>
            <dt>에디터</dt>
            <dd>{a.editors.map(who).join(", ") || "-"}</dd>
            {a.published_at && (
              <>
                <dt>발행</dt>
                <dd>
                  {a.published_at.slice(0, 10)} · {who(a.published_by)}
                </dd>
              </>
            )}
            <dt>판</dt>
            <dd>
              rev {a.rev} · {when(a.updated_at)}
            </dd>
          </dl>

          {err && <div className="error">{err}</div>}

          {editable && (
            <Link href={`/team/articles/${a.id}/edit`} className="btn-block">
              {a.status === "draft" ? "편집" : "에디터로 고치기"}
            </Link>
          )}
          {actions.map((act) => {
            const ui = ACTION_UI[act];
            return (
              <form key={act} action={flow} className="flow-act">
                <input type="hidden" name="id" value={a.id} />
                <input type="hidden" name="action" value={act} />
                {ui.memo && <textarea name="memo" rows={act === "request_changes" ? 3 : 2} required={ui.memo === "required"} placeholder={act === "request_changes" ? "고칠 점 (작성자에게 보임)" : "에디터에게 남길 말 (선택)"} />}
                <button type="submit" className={ui.primary ? "" : "secondary"}>
                  {FLOW_LABEL[act]}
                </button>
                <small className="muted">{ui.hint}</small>
              </form>
            );
          })}
          {me.role === "viewer" && <p className="muted">열람 권한입니다. 작성하려면 편집 권한자에게 작성 권한을 요청하세요.</p>}
          {a.status === "published" && (
            <p style={{ marginTop: 12 }}>
              <Link href={`/articles/${a.id}`}>사례집에서 보기 ↗</Link>
            </p>
          )}
        </div>

        <div className="panel">
          <h2 className="flow-h">검토 기록</h2>
          {notes.length === 0 && <p className="muted">아직 기록이 없습니다.</p>}
          <ol className="flow-notes">
            {notes.map((n) => (
              <li key={n.id} className={`k-${n.kind}`}>
                <div className="flow-note-head">
                  <b>{NOTE_LABEL[n.kind]}</b> · {who(n.author_id)} · {when(n.created_at)}
                </div>
                {n.body && <p>{n.body}</p>}
              </li>
            ))}
          </ol>
          {me.role !== "viewer" && (
            <form action={note} className="flow-act">
              <input type="hidden" name="id" value={a.id} />
              <textarea name="body" rows={2} required placeholder="메모 남기기" />
              <button type="submit" className="secondary">
                메모 남기기
              </button>
            </form>
          )}
        </div>

        <div className="panel">
          <h2 className="flow-h">수정 이력</h2>
          {revs.length === 0 ? (
            <p className="muted">첫 판입니다.</p>
          ) : (
            <ol className="flow-revs">
              {revs.map((r) => (
                <li key={r.id}>
                  <Link href={`/team/articles/${a.id}/diff?rev=${r.rev}`}>
                    rev {r.rev} → {r.rev + 1}
                  </Link>{" "}
                  <span className="muted">
                    {who(r.editor_id)} · {when(r.created_at)}
                    {r.via ? ` · ${r.via}` : ""}
                  </span>
                  {r.note && <div className="muted">{r.note}</div>}
                </li>
              ))}
            </ol>
          )}
        </div>

        {places.length > 0 && (
          <div className="panel">
            <h2 className="flow-h">관련 현장</h2>
            {places.map((p) => (
              <div key={p.code}>
                <Link href={`/team/p/${p.code}`}>
                  {p.code} {p.name}
                </Link>
              </div>
            ))}
          </div>
        )}
        <Link href="/team/articles" className="muted">
          ← 글 목록
        </Link>
      </aside>
    </div>
  );
}
