import { notFound, redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { KIND_LABEL, UserError, appendWiki, getPlace, reviseWikiSection, sectionView } from "@/lib/core";
import { cleanMarkdown } from "@/lib/mdClean";
import { requireMember } from "@/lib/teamSession";
import { SectionEditor } from "./SectionEditor";

export const dynamic = "force-dynamic";

async function save(_: { error?: string }, fd: FormData): Promise<{ error?: string }> {
  "use server";
  const me = await requireMember();
  const code = String(fd.get("code"));
  const section = String(fd.get("section"));
  const body = cleanMarkdown(String(fd.get("body_md") ?? ""));
  if (!body.trim()) return { error: "본문이 비었습니다." };
  try {
    if (fd.get("mode") === "replace") await reviseWikiSection(me, "web", { code, section, body_md: body, base_rev: Number(fd.get("base_rev")) });
    else await appendWiki(me, "web", { code, section, body_md: body });
  } catch (e) {
    if (e instanceof UserError) return { error: e.message };
    console.error(e);
    return { error: "저장하지 못했습니다. 다시 시도하세요." };
  }
  revalidatePath(`/team/p/${code}`);
  redirect(`/team/p/${code}#${encodeURIComponent(section)}`);
}

export default async function EditSection({ params, searchParams }: { params: Promise<{ code: string }>; searchParams: Promise<{ section?: string; mode?: string }> }) {
  const me = await requireMember();
  const code = decodeURIComponent((await params).code);
  const { section = "", mode: m } = await searchParams;
  const mode = m === "replace" ? "replace" : "append";
  if (me.role === "viewer") redirect(`/team/p/${code}`);
  let data;
  try {
    data = await getPlace(code);
  } catch (e) {
    if (e instanceof UserError) notFound();
    throw e;
  }
  const { place, wiki, sections } = data;
  if (!sections.includes(section)) notFound();
  const { current, latestRev } = sectionView(wiki.filter((b) => b.section === section));
  // 고쳐쓰기는 지금 보이는 블록들을 합친 본문에서 시작
  const initial = mode === "replace" ? current.map((b) => b.body_md.trim()).join("\n\n") + "\n" : "";

  return (
    <div style={{ marginBottom: 48 }}>
      <div className="eyebrow" style={{ marginTop: 24 }}>
        {KIND_LABEL[place.kind]} · {place.code} {place.name}
      </div>
      <h1>
        {section} <span className="muted">— {mode === "append" ? "이어쓰기" : "고쳐쓰기"}</span>
      </h1>
      <SectionEditor code={place.code} section={section} mode={mode} baseRev={latestRev} initial={initial} action={save} />
    </div>
  );
}
