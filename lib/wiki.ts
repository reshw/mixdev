// 위키 문서 — 읽기 · 저장(판) · 역사 · 역링크 · 분류 · 검색 · 렌더링. 웹 화면과 MCP 가 모두 이것만 부른다.
import type { Member } from "./auth";
import { KIND_LABEL, UserError, audit, createPlace, memberNames, type Place, type PlaceKind, type Source } from "./core";
import { db } from "./db";
import { renderMd } from "./md";
import {
  CITE_RE,
  LINK_RE,
  cleanTitle,
  docPath,
  extractRefs,
  getSection,
  listHeadings,
  listSections,
  mapOutsideFences,
  namespaceOf,
  normalizeBody,
  replaceSection,
} from "./wikiText";

export type Doc = {
  id: number;
  title: string;
  body_md: string;
  rev: number;
  code: string | null;
  created_by: string | null;
  created_at: string;
  updated_by: string | null;
  updated_at: string;
};

export type DocRev = {
  id: number;
  doc_id: number;
  rev: number;
  title: string;
  body_md: string;
  editor_id: string | null;
  via: string | null;
  summary: string | null;
  delta: number;
  created_at: string;
};

export { memberNames };

function check<T>(res: { data: T; error: { message: string } | null }): T {
  if (res.error) throw new Error(res.error.message);
  return res.data;
}

function requireWriter(m: Member) {
  if (m.role === "viewer") throw new UserError("읽기 전용 계정입니다. 편집 권한이 필요하면 관리자에게 요청하세요.");
}

/** 편집한 사람 표시: 웹에서 직접 고쳤으면 이름만, MCP 로 고쳤으면 '이름 (Claude)' */
export function viaLabel(via: string | null): string | null {
  if (!via || via === "web" || via === "migration") return null;
  return /claude/i.test(via) ? "Claude" : via;
}

// ───────── 읽기 ─────────

export async function getDocByTitle(title: string): Promise<Doc | null> {
  return check(await db().from("docs").select("*").eq("title", title).maybeSingle()) as Doc | null;
}

/** 제목 → 코드(C26-001) → 현장 별칭 순으로 찾는다. 제목이 아닌 것으로 찾았으면 redirected=true */
export async function findDoc(q: string): Promise<{ doc: Doc; redirected: boolean } | null> {
  const t = q.trim();
  const byTitle = await getDocByTitle(t);
  if (byTitle) return { doc: byTitle, redirected: false };
  const code = t.toUpperCase();
  if (/^[ACT]\d{2}-\d{3,}$/.test(code)) {
    const d = check(await db().from("docs").select("*").eq("code", code).maybeSingle()) as Doc | null;
    if (d) return { doc: d, redirected: true };
  }
  const p = check(await db().from("places").select("code").contains("aliases", [t]).limit(1)) as { code: string }[];
  if (p[0]) {
    const d = check(await db().from("docs").select("*").eq("code", p[0].code).maybeSingle()) as Doc | null;
    if (d) return { doc: d, redirected: true };
  }
  return null;
}

export async function getRev(docId: number, rev: number): Promise<DocRev | null> {
  return check(await db().from("doc_revs").select("*").eq("doc_id", docId).eq("rev", rev).maybeSingle()) as DocRev | null;
}

export async function listRevs(docId: number, limit = 200): Promise<DocRev[]> {
  return check(
    await db().from("doc_revs").select("id,doc_id,rev,title,editor_id,via,summary,delta,created_at").eq("doc_id", docId).order("rev", { ascending: false }).limit(limit),
  ) as DocRev[];
}

export type Change = { title: string; rev: number; editor_id: string | null; via: string | null; summary: string | null; delta: number; created_at: string };

export async function recentChanges(limit = 100): Promise<Change[]> {
  const rows = check(
    await db().from("doc_revs").select("rev,editor_id,via,summary,delta,created_at,docs(title)").order("created_at", { ascending: false }).limit(limit),
  ) as unknown as (Omit<Change, "title"> & { docs: { title: string } | null })[];
  return rows.map((r) => ({ ...r, title: r.docs?.title ?? "?" }));
}

export async function backlinks(title: string): Promise<string[]> {
  const rows = check(await db().from("doc_links").select("docs(title)").eq("kind", "link").eq("target", title)) as unknown as { docs: { title: string } | null }[];
  return rows.map((r) => r.docs?.title).filter((x): x is string => !!x).sort((a, b) => a.localeCompare(b, "ko"));
}

export async function categoryMembers(category: string): Promise<string[]> {
  const rows = check(await db().from("doc_links").select("docs(title)").eq("kind", "category").eq("target", category)) as unknown as { docs: { title: string } | null }[];
  return rows.map((r) => r.docs?.title).filter((x): x is string => !!x).sort((a, b) => a.localeCompare(b, "ko"));
}

export async function allCategories(): Promise<{ name: string; count: number }[]> {
  const rows = check(await db().from("doc_links").select("target").eq("kind", "category")) as { target: string }[];
  const n = new Map<string, number>();
  for (const r of rows) n.set(r.target, (n.get(r.target) ?? 0) + 1);
  return [...n].map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, "ko"));
}

export async function docsCitingSource(code: string): Promise<string[]> {
  const rows = check(await db().from("doc_links").select("docs(title)").eq("kind", "source").eq("target", code)) as unknown as { docs: { title: string } | null }[];
  return rows.map((r) => r.docs?.title).filter((x): x is string => !!x);
}

export async function listTemplates(): Promise<string[]> {
  const rows = check(await db().from("docs").select("title").like("title", "틀:%").order("title")) as { title: string }[];
  return rows.map((r) => r.title);
}

export async function listDocs(limit = 500): Promise<Pick<Doc, "title" | "code" | "updated_at">[]> {
  return check(await db().from("docs").select("title,code,updated_at").order("updated_at", { ascending: false }).limit(limit)) as Pick<Doc, "title" | "code" | "updated_at">[];
}

export async function getSourceByCode(code: string): Promise<Source | null> {
  return check(await db().from("sources").select("*").eq("code", code.toUpperCase()).maybeSingle()) as Source | null;
}

export async function placeOf(code: string | null): Promise<Place | null> {
  if (!code) return null;
  return check(await db().from("places").select("*").eq("code", code).maybeSingle()) as Place | null;
}

/** 검색: 제목 · 본문 · 자료. 정확히 같은 제목/코드/별칭은 호출하는 쪽에서 findDoc 으로 먼저 처리 */
export async function searchWiki(q: string, limit = 30) {
  const s = q.replace(/[%,()]/g, " ").trim();
  if (!s) return { docs: [], sources: [] };
  const [byTitle, byBody, srcs] = await Promise.all([
    db().from("docs").select("title,body_md,updated_at").ilike("title", `%${s}%`).limit(limit),
    db().from("docs").select("title,body_md,updated_at").ilike("body_md", `%${s}%`).limit(limit),
    db().from("sources").select("code,title,summary").or(`title.ilike.%${s}%,summary.ilike.%${s}%,code.ilike.%${s}%`).limit(limit),
  ]);
  const seen = new Set<string>();
  const docs: { title: string; snippet: string }[] = [];
  for (const d of [...(check(byTitle) as Doc[]), ...(check(byBody) as Doc[])]) {
    if (seen.has(d.title)) continue;
    seen.add(d.title);
    const i = d.body_md.toLowerCase().indexOf(s.toLowerCase());
    const snippet = (i >= 0 ? d.body_md.slice(Math.max(0, i - 60), i + 120) : d.body_md.slice(0, 160)).replace(/\s+/g, " ").trim();
    docs.push({ title: d.title, snippet });
  }
  return { docs, sources: check(srcs) as Pick<Source, "code" | "title" | "summary">[] };
}

// ───────── 저장 ─────────

async function refreshLinks(docId: number, title: string, body: string) {
  const r = extractRefs(body);
  check(await db().from("doc_links").delete().eq("doc_id", docId));
  // 틀 안의 [[분류:…]] 는 그 틀로 만든 문서용 — 틀 자신은 분류에 넣지 않는다
  const cats = namespaceOf(title) === "틀" ? [] : r.categories;
  const rows = [
    ...r.links.map((t) => ({ doc_id: docId, kind: "link", target: t })),
    ...cats.map((t) => ({ doc_id: docId, kind: "category", target: t })),
    ...r.sources.map((t) => ({ doc_id: docId, kind: "source", target: t })),
  ];
  if (rows.length) check(await db().from("doc_links").insert(rows));
}

export type SaveInput = {
  title: string;
  /** 편집을 시작할 때 본 판 번호. 새 문서면 0 */
  baseRev: number;
  /** 문서 전체 본문 (section 이 없을 때) */
  body?: string;
  /** 문단만 고칠 때: 문단 번호(0 = 머리말)와 그 문단의 새 본문(제목 줄 포함) */
  section?: number;
  sectionText?: string;
  summary?: string;
  code?: string | null;
};

export async function saveDoc(m: Member, via: string | null, input: SaveInput) {
  requireWriter(m);
  let title: string;
  try {
    title = cleanTitle(input.title);
  } catch (e) {
    throw new UserError((e as Error).message);
  }
  if (namespaceOf(title) === "자료") throw new UserError("자료:… 문서는 자료를 넣을 때(add_source) 자동으로 생깁니다. 직접 편집하지 않습니다.");
  const cur = await getDocByTitle(title);
  let body: string;
  let merged = false;

  if (input.section != null) {
    if (!cur) throw new UserError(`'${title}' 문서가 없습니다. 문단 편집은 있는 문서에서만 됩니다.`);
    const text = input.sectionText ?? "";
    if (cur.rev !== input.baseRev) {
      // 그 사이 다른 판이 생겼어도, 내가 고친 문단이 그대로면 최신 판에 합쳐 준다
      const base = await getRev(cur.id, input.baseRev);
      const was = base ? getSection(base.body_md, input.section) : null;
      const now = getSection(cur.body_md, input.section);
      const sameHeading = base && listSections(base.body_md)[input.section - 1]?.title === listSections(cur.body_md)[input.section - 1]?.title;
      if (was == null || now == null || was !== now || (input.section > 0 && !sameHeading))
        throw new UserError(`편집하는 사이 r${cur.rev} 에서 같은 문단이 바뀌었습니다. 최신 판을 다시 불러와 고친 뒤 base_rev=${cur.rev} 로 저장하세요.`);
      merged = true;
    }
    try {
      body = replaceSection(cur.body_md, input.section, text);
    } catch {
      throw new UserError(`${input.section}번 문단이 없습니다.`);
    }
  } else {
    body = normalizeBody(input.body ?? "");
    if (cur && cur.rev !== input.baseRev)
      throw new UserError(`편집하는 사이 다른 사람이 저장했습니다(지금 r${cur.rev}). 최신 판을 다시 불러와 합친 뒤 base_rev=${cur.rev} 로 저장하세요. 일부 문단만 고친다면 문단 편집(section)을 쓰면 자동으로 합쳐집니다.`);
  }
  if (!body.trim()) throw new UserError("본문이 비었습니다.");
  if (cur && body === cur.body_md) throw new UserError("바뀐 내용이 없습니다.");
  if (!cur && input.baseRev !== 0) throw new UserError(`'${title}' 문서가 없습니다. 새로 만들려면 base_rev=0 으로 저장하세요.`);

  // 인용한 자료 코드가 실제로 있는지
  const cites = extractRefs(body).sources;
  if (cites.length) {
    const rows = check(await db().from("sources").select("code").in("code", cites)) as { code: string }[];
    const missing = cites.filter((c) => !rows.some((r) => r.code === c));
    if (missing.length) throw new UserError(`없는 자료 코드: ${missing.join(", ")}. 자료를 먼저 넣으세요(add_source).`);
  }

  const res = await db().rpc("save_doc", {
    p_title: title,
    p_base_rev: cur ? cur.rev : 0,
    p_body: body,
    p_code: input.code ?? null,
    p_editor: m.id,
    p_via: via,
    p_summary: input.summary?.trim() || null,
  });
  if (res.error) {
    const c = /DOC_CONFLICT:(\d+)/.exec(res.error.message);
    if (c) throw new UserError(`방금 다른 사람이 저장했습니다(지금 r${c[1]}). 다시 불러와 주세요.`);
    throw new Error(res.error.message);
  }
  const doc = res.data as Doc;
  await refreshLinks(doc.id, doc.title, body);
  await audit(m, via, cur ? "edit_document" : "create_document", { title, section: input.section ?? null, summary: input.summary ?? null }, { rev: doc.rev });
  return { doc, created: !cur, merged };
}

/** 새 문서: 틀에서 출발하거나 본문을 바로. kind 를 주면 현장 · 사례 · 주제 코드를 발급해 묶는다 */
export async function createDoc(
  m: Member,
  via: string | null,
  input: { title: string; template?: string; body?: string; kind?: PlaceKind; summary?: string },
) {
  requireWriter(m);
  let title: string;
  try {
    title = cleanTitle(input.title);
  } catch (e) {
    throw new UserError((e as Error).message);
  }
  if (await getDocByTitle(title)) throw new UserError(`'${title}' 문서가 이미 있습니다. 편집하세요.`);
  let body = input.body?.trim() ? input.body : "";
  if (!body && input.template) {
    const t = await getDocByTitle(input.template.startsWith("틀:") ? input.template : `틀:${input.template}`);
    if (!t) throw new UserError(`틀 '${input.template}' 이 없습니다.`);
    body = templateBody(t.body_md);
  }
  if (!body.trim()) body = "(아직 내용이 없습니다)\n";
  let code: string | null = null;
  if (input.kind) {
    const r = await createPlace(m, via, { kind: input.kind, name: title, force: true });
    if (r.created) code = r.place.code;
  }
  return saveDoc(m, via, { title, baseRev: 0, body, summary: input.summary || (input.template ? `${input.template} 에서 새 문서` : "새 문서"), code });
}

/** 틀 문서에서 '틀 설명'(첫 제목 전 머리말 중 > 로 시작하는 안내)은 빼고 본문만 */
export function templateBody(md: string): string {
  return normalizeBody(md.replace(/^>\s?틀 설명.*$(\n>.*$)*/m, ""));
}

export async function revertDoc(m: Member, via: string | null, title: string, rev: number) {
  const cur = await getDocByTitle(title);
  if (!cur) throw new UserError("문서가 없습니다.");
  const old = await getRev(cur.id, rev);
  if (!old) throw new UserError(`r${rev} 판이 없습니다.`);
  return saveDoc(m, via, { title, baseRev: cur.rev, body: old.body_md, summary: `r${rev} 판으로 되돌림` });
}

// ───────── 렌더링 ─────────

export type TocEntry = { id: string; num: string; level: number; text: string };
export type Note = { n: number; html: string };

const escHtml = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
const urlSafe = (p: string) => p.replace(/\(/g, "%28").replace(/\)/g, "%29");

/** 위키 문법 → HTML. editBase 를 주면 제목마다 [편집] 링크 */
export async function renderWiki(body: string, opts: { title?: string; editable?: boolean } = {}) {
  const refs = extractRefs(body);

  // 링크 대상이 있는 문서인지 (제목 · 코드)
  const targets = refs.links.filter((t) => !t.startsWith("자료:"));
  const existing = new Set<string>();
  if (targets.length) {
    const [byTitle, byCode] = await Promise.all([
      db().from("docs").select("title").in("title", targets),
      db().from("docs").select("code").in("code", targets.map((t) => t.toUpperCase())),
    ]);
    for (const r of check(byTitle) as { title: string }[]) existing.add(r.title);
    for (const r of check(byCode) as { code: string }[]) existing.add(r.code);
  }
  const srcCodes = [...new Set([...refs.sources, ...refs.links.filter((t) => t.startsWith("자료:")).map((t) => t.slice(3).trim().toUpperCase())])];
  const sources = srcCodes.length ? (check(await db().from("sources").select("code,title,url,published_at,visibility").in("code", srcCodes)) as Source[]) : [];
  const srcBy = new Map(sources.map((s) => [s.code, s]));
  for (const s of sources) existing.add(`자료:${s.code}`);

  // 1) 위키 문법 → 마크다운 (코드 블록 밖에서만)
  const notes: Note[] = [];
  const citeNo = new Map<string, number>();
  const md = mapOutsideFences(body, (line) => {
    let l = line.replace(LINK_RE, (_all, target: string, label?: string) => {
      const t = target.trim();
      if (/^분류:/.test(t)) return ""; // 분류는 아래 상자로
      const [page, frag] = t.split("#");
      const shown = (label ?? t).trim();
      const href = urlSafe(docPath(page.trim())) + (frag ? `#${encodeURIComponent(frag)}` : "");
      return `[${shown}](${href})`;
    });
    l = l.replace(/\[\*\s*([^\[\]]+?)\]|\[(S-\d{6})\]/g, (_all, note?: string, code?: string) => {
      if (code) {
        if (!srcBy.has(code)) return `[${code}]`;
        let n = citeNo.get(code);
        if (!n) {
          n = notes.length + 1;
          citeNo.set(code, n);
          const s = srcBy.get(code)!;
          notes.push({
            n,
            html: `<a href="${escHtml(docPath(`자료:${code}`))}">${escHtml(s.title)}</a>${s.published_at ? ` <span class="muted">· ${escHtml(s.published_at)}</span>` : ""}`,
          });
        }
        return `[[${n}]](#fn-${n})`;
      }
      const n = notes.length + 1;
      notes.push({ n, html: renderMd(note!.trim()).replace(/^<p>|<\/p>\s*$/g, "") });
      return `[[${n}]](#fn-${n})`;
    });
    return l;
  });

  // 2) 마크다운 → HTML
  let html = renderMd(md);

  // 3) 없는 문서 링크는 빨갛게
  html = html.replace(/<a href="(\/w\/[^"#]+)(#[^"]*)?">/g, (all, path: string) => {
    const t = path
      .slice(3)
      .split("/")
      .map((p) => {
        try {
          return decodeURIComponent(p);
        } catch {
          return p;
        }
      })
      .join("/");
    return existing.has(t) || existing.has(t.toUpperCase()) ? all.replace("<a ", '<a class="wl" ') : all.replace("<a ", '<a class="wl wl-new" title="없는 문서 — 눌러서 만들기" ');
  });

  // 4) 제목에 문단 번호 · id · [편집]
  const toc: TocEntry[] = [];
  const mdHeads = listHeadings(body);
  const htmlHeads = html.match(/<h[1-4]>/g)?.length ?? 0;
  const canSectionEdit = !!opts.editable && !!opts.title && mdHeads.length === htmlHeads;
  const levels = [...new Set(mdHeads.map((h) => h.level))].sort();
  const counters: number[] = [];
  let k = 0;
  html = html.replace(/<h([1-4])>([\s\S]*?)<\/h\1>/g, (_all, lv: string, inner: string) => {
    k++;
    const depth = Math.max(0, levels.indexOf(Number(lv)));
    counters.length = depth + 1;
    counters[depth] = (counters[depth] ?? 0) + 1;
    for (let i = 0; i < depth; i++) counters[i] = counters[i] || 1;
    const num = counters.join(".") + ".";
    const id = `s-${counters.join(".")}`;
    const text = inner.replace(/<[^>]+>/g, "").replace(/&amp;/g, "&").replace(/&#39;/g, "'").replace(/&quot;/g, '"').trim();
    toc.push({ id, num, level: depth + 2, text });
    const edit = canSectionEdit ? ` <a class="sec-edit" href="${escHtml(docPath(opts.title!, "/edit"))}?section=${k}">[편집]</a>` : "";
    const tag = `h${Math.min(depth + 2, 4)}`;
    return `<${tag} id="${id}" class="wh"><a class="wh-num" href="#toc">${num}</a> <span class="wh-text">${inner}</span>${edit}</${tag}>`;
  });

  return { html, toc, notes, categories: refs.categories };
}

export const KIND_NAME = KIND_LABEL;
