import { redirect } from "next/navigation";
import { requireMember } from "@/lib/teamSession";
import { listTemplates } from "@/lib/wiki";
import { cleanTitle, docPath } from "@/lib/wikiText";

export const dynamic = "force-dynamic";
export const metadata = { title: "새 문서" };

async function go(fd: FormData) {
  "use server";
  const raw = String(fd.get("title") ?? "");
  const template = String(fd.get("template") ?? "");
  let title: string;
  try {
    title = cleanTitle(raw);
  } catch (e) {
    redirect(`/new?error=${encodeURIComponent((e as Error).message)}`);
  }
  redirect(docPath(title, "/edit") + (template ? `?template=${encodeURIComponent(template)}` : ""));
}

export default async function NewPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const me = await requireMember();
  if (me.role === "viewer") redirect("/");
  const { error } = await searchParams;
  const templates = await listTemplates();
  return (
    <article className="wk-doc">
      <header className="wk-head">
        <h1>새 문서</h1>
      </header>
      <form action={go} className="wk-newform">
        <label className="field">
          <span>문서 제목 — 단지명 · 주제명처럼 부르는 이름 그대로 (예: 과천 펜타원, 지식산업센터 상가 공실)</span>
          <input name="title" required maxLength={100} autoFocus />
        </label>
        <fieldset className="wk-tpl">
          <legend>틀 — 기본 목차로 시작 (나중에 마음대로 고쳐도 됩니다)</legend>
          {templates.map((t, i) => (
            <label key={t}>
              <input type="radio" name="template" value={t} defaultChecked={i === 0} /> {t.replace(/^틀:/, "")}
            </label>
          ))}
          <label>
            <input type="radio" name="template" value="" defaultChecked={!templates.length} /> 빈 문서
          </label>
        </fieldset>
        {error && <p className="error">{error}</p>}
        <button type="submit">편집 시작</button>
      </form>
    </article>
  );
}
