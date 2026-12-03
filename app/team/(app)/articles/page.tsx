import Link from "next/link";
import { ARTICLE_TYPE_LABEL, listArticles, memberNames, type Article } from "@/lib/core";
import { db } from "@/lib/db";
import { requireMember } from "@/lib/teamSession";

export const dynamic = "force-dynamic";

/** 초안 중 '수정 요청' 을 받은 뒤 아직 다시 올리지 않은 글 */
async function changesRequested(ids: number[]) {
  if (!ids.length) return new Set<number>();
  const { data } = await db().from("article_notes").select("article_id,kind,created_at").in("article_id", ids).in("kind", ["request_changes", "submit"]).order("created_at");
  const last = new Map<number, string>();
  for (const n of data ?? []) last.set(n.article_id, n.kind);
  return new Set([...last].filter(([, k]) => k === "request_changes").map(([id]) => id));
}

export default async function TeamArticles() {
  const me = await requireMember();
  const rows = await listArticles({ limit: 200 });
  const names = await memberNames(rows.flatMap((a) => [...a.authors, ...a.editors]));
  const requested = await changesRequested(rows.filter((a) => a.status === "draft").map((a) => a.id));
  const ed = me.role === "editor";

  const review = rows.filter((a) => a.status === "review");
  const drafts = rows.filter((a) => a.status === "draft");
  const mineFixes = drafts.filter((a) => requested.has(a.id) && a.authors.includes(me.id));
  const published = rows.filter((a) => a.status === "published");

  const sections: { key: string; title: string; hint: string; list: Article[]; empty: string }[] = [
    ...(ed ? [{ key: "todo", title: "검토할 글", hint: "작성자가 올린 글입니다. 고치고 발행하거나, 수정 요청으로 돌려보내세요.", list: review, empty: "검토 대기 중인 글이 없습니다." }] : []),
    ...(!ed && mineFixes.length ? [{ key: "fix", title: "수정 요청 받은 글", hint: "에디터 메모를 보고 고친 뒤 다시 검토 요청하세요.", list: mineFixes, empty: "" }] : []),
    { key: "draft", title: "초안", hint: "작성 중인 글. 다 쓰면 검토 요청을 누르세요.", list: drafts, empty: "초안이 없습니다." },
    ...(!ed ? [{ key: "review", title: "검토 중", hint: "에디터가 보고 있습니다. 이 동안은 에디터만 고칠 수 있습니다.", list: review, empty: "검토 중인 글이 없습니다." }] : []),
    { key: "pub", title: "발행", hint: "사례집에 나간 글. 에디터는 바로 고칠 수 있습니다.", list: published, empty: "발행된 글이 없습니다." },
  ];

  return (
    <div style={{ marginBottom: 64 }}>
      <div className="list-head">
        <div>
          <div className="eyebrow" style={{ marginTop: 24 }}>
            글 관리 · {ed ? "에디터" : "작성자"}
          </div>
          <h1>작성 → 검토 → 발행</h1>
        </div>
        {me.role !== "viewer" && (
          <Link href="/team/articles/new" className="btn-inline">
            새 글
          </Link>
        )}
      </div>
      <p className="muted">작성자가 초안을 쓰고 검토 요청을 하면, 에디터가 고치거나 수정 요청으로 돌려보내고, 발행합니다. Claude 로 쓴 초안도 여기 모입니다.</p>
      {sections.map((s) => (
        <section key={s.key}>
          <h2>
            {s.title} <span className="muted">({s.list.length})</span>
          </h2>
          <p className="muted" style={{ marginTop: -6 }}>
            {s.hint}
          </p>
          {s.list.length === 0 ? (
            <div className="empty-sec">{s.empty}</div>
          ) : (
            <ul className="feed">
              {s.list.map((a) => (
                <li key={a.id}>
                  <span className="code muted">#{a.id}</span> <span className={`type-tag t-${a.type}`}>{ARTICLE_TYPE_LABEL[a.type]}</span>{" "}
                  {requested.has(a.id) && <span className="tag-req">수정 요청</span>} <Link href={`/team/articles/${a.id}`}>{a.title}</Link>
                  <div className="muted">
                    작성 {a.authors.map((id) => names.get(id) ?? "?").join(", ")}
                    {a.editors.length > 0 && <> · 에디터 {a.editors.map((id) => names.get(id) ?? "?").join(", ")}</>} · rev {a.rev} · {a.updated_at.slice(0, 16).replace("T", " ")}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      ))}
    </div>
  );
}
