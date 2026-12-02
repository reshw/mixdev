import Link from "next/link";
import { ARTICLE_STATUS_LABEL, ARTICLE_TYPE_LABEL, listArticles, memberNames, type ArticleStatus } from "@/lib/core";

export const dynamic = "force-dynamic";

const ORDER: ArticleStatus[] = ["review", "draft", "published"];

export default async function TeamArticles() {
  const rows = await listArticles({ limit: 200 });
  const names = await memberNames(rows.flatMap((a) => a.authors));

  return (
    <div style={{ marginBottom: 64 }}>
      <div className="eyebrow" style={{ marginTop: 32 }}>웹진 글</div>
      <h1>초안 · 검토 · 발행</h1>
      <p className="muted">Claude 에게 “A26-001 위키로 사례조사 초안 써줘” 라고 하면 여기 초안이 생깁니다. 검토 요청된 글은 편집 권한자가 발행합니다.</p>
      {ORDER.map((st) => {
        const list = rows.filter((a) => a.status === st);
        return (
          <section key={st}>
            <h2>
              {ARTICLE_STATUS_LABEL[st]} <span className="muted">({list.length})</span>
            </h2>
            {list.length === 0 ? (
              <div className="empty-sec">없음</div>
            ) : (
              <ul className="feed">
                {list.map((a) => (
                  <li key={a.id}>
                    <span className="code muted">#{a.id}</span> <span className={`type-tag t-${a.type}`}>{ARTICLE_TYPE_LABEL[a.type]}</span>{" "}
                    <Link href={`/team/articles/${a.id}`}>{a.title}</Link>
                    <div className="muted">
                      {a.authors.map((id) => names.get(id) ?? "?").join(", ")} · rev {a.rev} · 수정 {a.updated_at.slice(0, 16).replace("T", " ")}
                      {a.place_codes.length > 0 && <> · {a.place_codes.join(", ")}</>}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>
        );
      })}
    </div>
  );
}
