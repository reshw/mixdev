import type { Metadata } from "next";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { DocHead } from "@/components/DocHead";
import { UserError, type PlaceKind } from "@/lib/core";
import { requireMember } from "@/lib/teamSession";
import { createDoc, findDoc, getDocByTitle, listTemplates, saveDoc, templateBody } from "@/lib/wiki";
import { cleanTitle, docPath, getSection, listSections, namespaceOf, titleFromParams } from "@/lib/wikiText";
import { EditForm } from "./EditForm";

export const dynamic = "force-dynamic";

type Props = { params: Promise<{ title: string[] }>; searchParams: Promise<{ section?: string; template?: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  return { title: `${titleFromParams((await params).title)} (편집)` };
}

async function save(_s: { error?: string }, fd: FormData): Promise<{ error?: string }> {
  "use server";
  const me = await requireMember();
  const title = String(fd.get("title") ?? "");
  const body = String(fd.get("body_md") ?? "");
  const summary = String(fd.get("summary") ?? "").trim() || undefined;
  const baseRev = Number(fd.get("base_rev") ?? 0);
  const sectionRaw = fd.get("section");
  const section = sectionRaw == null || sectionRaw === "" ? null : Number(sectionRaw);
  const kind = String(fd.get("kind") ?? "") as PlaceKind | "";
  try {
    if (baseRev === 0 && !(await getDocByTitle(title))) {
      await createDoc(me, "web", { title, body, kind: kind || undefined, summary });
    } else if (section != null) {
      await saveDoc(me, "web", { title, baseRev, section, sectionText: body, summary });
    } else {
      await saveDoc(me, "web", { title, baseRev, body, summary });
    }
  } catch (e) {
    if (e instanceof UserError) return { error: e.message };
    throw e;
  }
  revalidatePath(docPath(title));
  redirect(docPath(title));
}

export default async function EditPage({ params, searchParams }: Props) {
  const me = await requireMember();
  const raw = titleFromParams((await params).title);
  const { section: secParam, template } = await searchParams;
  if (me.role === "viewer") redirect(docPath(raw));

  let title: string;
  try {
    title = cleanTitle(raw);
  } catch (e) {
    return (
      <article className="wk-doc">
        <h1>문서 제목을 쓸 수 없습니다</h1>
        <p className="error">{(e as Error).message}</p>
      </article>
    );
  }
  if (namespaceOf(title) === "자료") redirect(docPath(title));

  const doc = await getDocByTitle(title);
  if (!doc) {
    // 코드 · 별칭으로 들어왔으면 그 문서 편집으로
    const found = await findDoc(title);
    if (found) redirect(docPath(found.doc.title, "/edit"));
  }

  const templates = await listTemplates();
  let initial = "";
  let section: number | null = null;
  let heading: string | null = null;
  if (doc) {
    if (secParam != null) {
      section = Number(secParam);
      const text = Number.isInteger(section) ? getSection(doc.body_md, section) : null;
      if (text == null) redirect(docPath(title, "/edit"));
      initial = text;
      heading = section === 0 ? "머리말" : listSections(doc.body_md)[section - 1]?.title ?? null;
    } else initial = doc.body_md;
  } else if (template) {
    const t = await getDocByTitle(template);
    if (t) initial = templateBody(t.body_md);
  }

  return (
    <article className="wk-doc wk-edit">
      <DocHead title={title} tab="edit" canEdit exists={!!doc} />
      <p className="wk-meta">
        {doc ? (
          <>
            r{doc.rev} 판을 고칩니다{heading ? <> · <b>{heading}</b> 문단만</> : " · 문서 전체"}. 편집하는 사이 다른 사람이 다른 문단을 고쳤다면 자동으로 합쳐 저장됩니다.
          </>
        ) : (
          <>새 문서입니다. 틀을 고르면 기본 목차가 채워집니다 — 목차는 문서에 맞게 얼마든지 바꿔도 됩니다.</>
        )}
      </p>
      <EditForm
        key={`${template ?? ""}:${section ?? "all"}`}
        title={title}
        baseRev={doc?.rev ?? 0}
        section={section}
        initial={initial}
        isNew={!doc}
        templates={templates}
        template={doc ? null : (template ?? null)}
        cancelHref={docPath(title)}
        action={save}
      />
    </article>
  );
}
