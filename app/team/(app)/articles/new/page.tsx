import { redirect } from "next/navigation";
import { ARTICLE_TYPE_LABEL, UserError, draftArticle, type ArticleType } from "@/lib/core";
import { CASE_OUTLINE } from "@/lib/guides";
import { requireMember } from "@/lib/teamSession";

export const dynamic = "force-dynamic";

/** 사례조사는 가이드 목차 뼈대로 시작한다 (빈칸은 '(자료 없음)') */
function skeleton(type: ArticleType) {
  if (type === "case") return CASE_OUTLINE.map((s) => `${"#".repeat(s.h)} ${s.title}\n\n(자료 없음)`).join("\n\n");
  return "## 요약\n\n(작성 중)\n\n## 본문\n\n(작성 중)";
}

async function create(fd: FormData) {
  "use server";
  const me = await requireMember();
  const type = String(fd.get("type")) as ArticleType;
  let id: number;
  try {
    if (!(type in ARTICLE_TYPE_LABEL)) throw new UserError("글 유형을 고르세요.");
    const a = await draftArticle(me, "web", { type, title: String(fd.get("title") ?? "").trim(), body_md: skeleton(type) });
    id = a.id;
  } catch (e) {
    redirect(`/team/articles/new?err=${encodeURIComponent(e instanceof UserError ? e.message : "만들지 못했습니다.")}`);
  }
  redirect(`/team/articles/${id}/edit`);
}

export default async function NewArticle({ searchParams }: { searchParams: Promise<{ err?: string }> }) {
  const me = await requireMember();
  if (me.role === "viewer") redirect("/team/articles");
  const { err } = await searchParams;
  return (
    <div style={{ maxWidth: 560, marginBottom: 64 }}>
      <div className="eyebrow" style={{ marginTop: 24 }}>글 관리</div>
      <h1>새 글</h1>
      <p className="muted">초안을 만들고 바로 편집 화면으로 갑니다. 사례조사는 팀 공용 목차 뼈대로 시작합니다. Claude 로 쓰려면 “C26-001 사례조사 초안 써줘” 처럼 말하면 됩니다.</p>
      <form action={create} className="panel" style={{ display: "grid", gap: 12 }}>
        <label className="field">
          <span>유형</span>
          <select name="type" defaultValue="case">
            {(Object.keys(ARTICLE_TYPE_LABEL) as ArticleType[]).map((t) => (
              <option key={t} value={t}>
                {ARTICLE_TYPE_LABEL[t]}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          <span>제목</span>
          <input name="title" required minLength={4} placeholder="사업명(브랜드)" />
        </label>
        {err && <div className="error">{err}</div>}
        <button type="submit">초안 만들기</button>
      </form>
    </div>
  );
}
