import { notFound, redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { ARTICLE_STATUS_LABEL, UserError, canEdit, getArticle, updateArticle } from "@/lib/core";
import { cleanMarkdown } from "@/lib/mdClean";
import { requireMember } from "@/lib/teamSession";
import { Editor } from "./Editor";

export const dynamic = "force-dynamic";

async function save(_: { error?: string }, fd: FormData): Promise<{ error?: string }> {
  "use server";
  const me = await requireMember();
  const id = Number(fd.get("id"));
  const str = (k: string) => String(fd.get(k) ?? "");
  try {
    await updateArticle(me, "web", {
      id,
      base_rev: Number(fd.get("base_rev")),
      title: str("title").trim(),
      dek: str("dek").trim(),
      // 편집기 출력 정리: \[S-000012] 이스케이프 · 표 칸 공백 등 (각주 인용이 살아 있게)
      body_md: cleanMarkdown(str("body_md")),
      cover_url: str("cover_url").trim(),
      note: str("note").trim() || undefined,
    });
  } catch (e) {
    if (e instanceof UserError) return { error: e.message };
    console.error(e);
    return { error: "저장하지 못했습니다. 다시 시도하세요." };
  }
  revalidatePath(`/team/articles/${id}`);
  revalidatePath(`/articles/${id}`);
  revalidatePath("/");
  redirect(`/team/articles/${id}?saved=1`);
}

export default async function EditArticle({ params }: { params: Promise<{ id: string }> }) {
  const me = await requireMember();
  const id = Number((await params).id);
  const a = Number.isInteger(id) ? await getArticle(id) : null;
  if (!a) notFound();
  if (!canEdit(me, a)) redirect(`/team/articles/${id}?err=${encodeURIComponent(`${ARTICLE_STATUS_LABEL[a.status]} 상태의 글은 에디터만 고칠 수 있습니다.`)}`);

  return (
    <div style={{ marginBottom: 48 }}>
      <div className="eyebrow" style={{ marginTop: 24 }}>
        #{a.id} · {ARTICLE_STATUS_LABEL[a.status]} · rev {a.rev} 편집
      </div>
      {a.status === "published" && <p className="ed-warn">발행된 글입니다. 저장하면 사례집에 바로 반영됩니다.</p>}
      <Editor
        action={save}
        init={{ id: a.id, rev: a.rev, title: a.title, dek: a.dek ?? "", cover_url: a.cover_url ?? "", body_md: a.body_md, isEditor: me.role === "editor", status: a.status }}
      />
    </div>
  );
}
