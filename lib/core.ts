// 도메인 로직 1벌 — MCP · 웹 · (나중의) REST 가 모두 이것만 호출한다.
import { createHash } from "node:crypto";
import { db } from "./db";
import type { Member } from "./auth";
import { checkArticle } from "./guides";

export type PlaceKind = "analysis" | "case" | "topic";

export const KIND_LABEL: Record<PlaceKind, string> = {
  analysis: "분석현장",
  case: "사례",
  topic: "주제",
};

export const SECTIONS: Record<PlaceKind, string[]> = {
  analysis: ["개요", "입지·접근성", "시장지표", "경쟁·공급", "사례비교", "인허가·규제", "리스크", "미결사항", "타임라인"],
  // 사례조사 글 목차(lib/guides.ts CASE_OUTLINE)와 같은 순서 — 위키에 쌓은 것이 글의 같은 자리로 간다
  case: ["개요", "개발구조", "용도별 현황", "분양전략", "MD·테넌트", "시행사 역량", "도면·사진", "주변 상권", "시사점"],
  topic: ["요약", "수요", "공급", "가격", "정책", "사례", "시사점"],
};

export const SOURCE_KINDS = ["url", "pdf", "image", "note", "table", "transcript"] as const;

export class UserError extends Error {}

export type Place = {
  code: string;
  kind: PlaceKind;
  name: string;
  aliases: string[];
  address: string | null;
  region: string | null;
  use_type: string | null;
  status: string;
  description: string | null;
  created_by: string | null;
  created_at: string;
  updated_at: string;
};

export type Source = {
  id: number;
  code: string;
  kind: string;
  title: string;
  url: string | null;
  content_md: string | null;
  summary: string;
  key_points: string[];
  published_at: string | null;
  collected_by: string | null;
  via: string | null;
  visibility: "team" | "restricted";
  created_at: string;
};

export type WikiBlock = {
  id: number;
  place_code: string;
  section: string;
  body_md: string;
  source_ids: number[];
  op: "append" | "replace";
  rev: number;
  author_id: string | null;
  via: string | null;
  created_at: string;
};

const CODE_RE = /^[ACT]\d{2}-\d{3,}$/;

function check<T>(res: { data: T; error: { message: string } | null }): T {
  if (res.error) throw new Error(res.error.message);
  return res.data;
}

export async function audit(actor: Member | null, via: string | null, tool: string, args: unknown, result: unknown) {
  await db().from("audit_log").insert({ actor: actor?.id ?? null, via, tool, args, result });
}

function requireWriter(m: Member) {
  if (m.role === "viewer") throw new UserError("읽기 전용 계정입니다. 쓰기 권한이 필요하면 관리자에게 요청하세요.");
}

async function memberNames(ids: (string | null)[]): Promise<Map<string, string>> {
  const uniq = [...new Set(ids.filter((x): x is string => !!x))];
  if (!uniq.length) return new Map();
  const rows = check(await db().from("members").select("id,name").in("id", uniq)) as { id: string; name: string }[];
  return new Map(rows.map((r) => [r.id, r.name]));
}

// ───────── 조회 ─────────

export async function listPlaces(opts: { kind?: PlaceKind; query?: string; limit?: number } = {}) {
  let q = db().from("places").select("*").order("updated_at", { ascending: false }).limit(opts.limit ?? 50);
  if (opts.kind) q = q.eq("kind", opts.kind);
  if (opts.query) q = q.or(`name.ilike.%${opts.query.replace(/[%,()]/g, "")}%,address.ilike.%${opts.query.replace(/[%,()]/g, "")}%`);
  return check(await q) as Place[];
}

export async function getPlaceRow(code: string): Promise<Place | null> {
  return check(await db().from("places").select("*").eq("code", code.toUpperCase()).maybeSingle()) as Place | null;
}

export async function getPlace(code: string) {
  const place = await getPlaceRow(code);
  if (!place) throw new UserError(`현장 코드 ${code} 를 찾을 수 없습니다. list_places 나 search 로 코드를 확인하세요.`);
  const [blocks, links] = await Promise.all([
    db().from("wiki_blocks").select("*").eq("place_code", place.code).order("rev"),
    db().from("source_links").select("source_id").eq("place_code", place.code),
  ]);
  const wiki = check(blocks) as WikiBlock[];
  const ids = (check(links) as { source_id: number }[]).map((l) => l.source_id);
  const sources = ids.length
    ? (check(await db().from("sources").select("*").in("id", ids).order("created_at", { ascending: false })) as Source[])
    : [];
  const names = await memberNames([...wiki.map((b) => b.author_id), ...sources.map((s) => s.collected_by), place.created_by]);
  const sections = SECTIONS[place.kind];
  const extra = [...new Set(wiki.map((b) => b.section).filter((s) => !sections.includes(s)))];
  return { place, wiki, sources, names, sections: [...sections, ...extra] };
}

export async function search(query: string, codes?: string[], limit = 20) {
  const res = await db().rpc("search_all", {
    p_query: query,
    p_codes: codes?.length ? codes.map((c) => c.toUpperCase()) : null,
    p_limit: limit,
  });
  return check(res) as { kind: string; ref: string; place_code: string | null; title: string; snippet: string; score: number; at: string }[];
}

export async function recentActivity(limit = 20) {
  const [blocks, sources] = await Promise.all([
    db().from("wiki_blocks").select("*").order("created_at", { ascending: false }).limit(limit),
    db().from("sources").select("*").order("created_at", { ascending: false }).limit(limit),
  ]);
  return { blocks: check(blocks) as WikiBlock[], sources: check(sources) as Source[] };
}

// ───────── 쓰기 ─────────

export async function createPlace(
  m: Member,
  via: string | null,
  input: {
    kind: PlaceKind;
    name: string;
    address?: string;
    region?: string;
    use_type?: string;
    description?: string;
    aliases?: string[];
    force?: boolean;
  },
) {
  requireWriter(m);
  if (!input.force) {
    const clean = input.name.replace(/[%,()]/g, "");
    let q = db().from("places").select("code,kind,name,address").eq("kind", input.kind).ilike("name", `%${clean}%`).limit(5);
    const similar = check(await q) as Pick<Place, "code" | "kind" | "name" | "address">[];
    let byAddr: typeof similar = [];
    if (input.address) {
      q = db().from("places").select("code,kind,name,address").eq("address", input.address).limit(5);
      byAddr = check(await q) as typeof similar;
    }
    const candidates = [...new Map([...similar, ...byAddr].map((p) => [p.code, p])).values()];
    if (candidates.length) return { created: false as const, candidates };
  }
  const row = check(
    await db().rpc("create_place", {
      p_kind: input.kind,
      p_name: input.name,
      p_address: input.address ?? null,
      p_region: input.region ?? null,
      p_use_type: input.use_type ?? null,
      p_description: input.description ?? null,
      p_aliases: input.aliases ?? [],
      p_created_by: m.id,
    }),
  ) as Place;
  await audit(m, via, "create_place", input, { code: row.code });
  return { created: true as const, place: row };
}

async function assertCodes(codes: string[]): Promise<string[]> {
  const norm = [...new Set(codes.map((c) => c.trim().toUpperCase()))];
  const bad = norm.filter((c) => !CODE_RE.test(c));
  if (bad.length) throw new UserError(`코드 형식이 아닙니다: ${bad.join(", ")} (예: A26-001)`);
  const found = check(await db().from("places").select("code").in("code", norm)) as { code: string }[];
  const missing = norm.filter((c) => !found.some((f) => f.code === c));
  if (missing.length) throw new UserError(`없는 코드: ${missing.join(", ")}. 먼저 create_place 로 만드세요.`);
  return norm;
}

export async function addSource(
  m: Member,
  via: string | null,
  input: {
    codes: string[];
    kind: (typeof SOURCE_KINDS)[number];
    title: string;
    url?: string;
    content_md?: string;
    summary: string;
    key_points?: string[];
    published_at?: string;
  },
) {
  requireWriter(m);
  const codes = await assertCodes(input.codes);
  if (!input.url && !input.content_md) throw new UserError("url 또는 content_md 중 하나는 있어야 합니다.");
  if (input.kind === "table" && !input.published_at)
    throw new UserError("엑셀 · 통계표 자료는 기준일(published_at, YYYY-MM-DD)이 필요합니다. 시트마다 기준일이 다를 수 있으니 시트 하나를 자료 하나로 넣고 그 시트의 기준일을 적으세요.");
  const url = input.url?.trim() || null;
  const hash = createHash("sha256")
    .update((url ?? input.content_md ?? "").replace(/\s+/g, " ").trim())
    .digest("hex");

  // 중복: 같은 URL 이나 같은 본문이면 기존 자료에 코드만 연결
  let existing: Source | null = null;
  if (url) existing = check(await db().from("sources").select("*").eq("url", url).maybeSingle()) as Source | null;
  if (!existing) existing = check(await db().from("sources").select("*").eq("content_hash", hash).maybeSingle()) as Source | null;

  let source: Source;
  let duplicate = false;
  if (existing) {
    source = existing;
    duplicate = true;
  } else {
    source = check(
      await db()
        .from("sources")
        .insert({
          kind: input.kind,
          title: input.title,
          url,
          content_md: input.content_md ?? null,
          summary: input.summary,
          key_points: input.key_points ?? [],
          published_at: input.published_at || null,
          collected_by: m.id,
          via,
          content_hash: hash,
        })
        .select("*")
        .single(),
    ) as Source;
  }
  if (codes.length) {
    check(
      await db()
        .from("source_links")
        .upsert(codes.map((c) => ({ source_id: source.id, place_code: c, linked_by: m.id })), { ignoreDuplicates: true }),
    );
    await db().from("places").update({ updated_at: new Date().toISOString() }).in("code", codes);
  }
  await audit(m, via, "add_source", { ...input, content_md: input.content_md ? `[${input.content_md.length}자]` : undefined }, { code: source.code, duplicate });
  return { source, duplicate, codes };
}

export async function appendWiki(
  m: Member,
  via: string | null,
  input: { code: string; section: string; body_md: string; source_codes?: string[] },
) {
  requireWriter(m);
  const place = await getPlaceRow(input.code);
  if (!place) throw new UserError(`현장 코드 ${input.code} 를 찾을 수 없습니다.`);
  const sections = SECTIONS[place.kind];
  if (!sections.includes(input.section) && input.section !== "기타")
    throw new UserError(`${KIND_LABEL[place.kind]} 위키 섹션은 다음 중 하나입니다: ${sections.join(", ")}, 기타`);

  const { sourceIds, sCodes } = await linkWikiSources(m, place.code, input.source_codes, input.body_md);
  const block = check(
    await db().rpc("append_wiki", {
      p_code: place.code,
      p_section: input.section,
      p_body: input.body_md,
      p_source_ids: sourceIds,
      p_author: m.id,
      p_via: via,
    }),
  ) as WikiBlock;
  await audit(m, via, "append_wiki", { code: place.code, section: input.section, source_codes: sCodes }, { rev: block.rev });
  return { block, place };
}

/** 위키 블록에 단 자료 코드(명시 + 본문 속 S-000012) 확인 · 현장에 자동 연결 */
async function linkWikiSources(m: Member, placeCode: string, codes: string[] | undefined, body: string) {
  const sCodes = [...new Set([...(codes ?? []), ...(body.match(/S-\d{6}/g) ?? [])].map((s) => s.trim().toUpperCase()))];
  let sourceIds: number[] = [];
  if (sCodes.length) {
    const rows = check(await db().from("sources").select("id,code").in("code", sCodes)) as { id: number; code: string }[];
    const missing = sCodes.filter((c) => !rows.some((r) => r.code === c));
    if (missing.length) throw new UserError(`없는 자료 코드: ${missing.join(", ")}. add_source 로 먼저 넣으세요.`);
    sourceIds = rows.map((r) => r.id);
    // 인용한 자료가 이 현장에 아직 안 묶여 있으면 자동 연결
    check(
      await db()
        .from("source_links")
        .upsert(sourceIds.map((id) => ({ source_id: id, place_code: placeCode, linked_by: m.id })), { ignoreDuplicates: true }),
    );
  }
  return { sourceIds, sCodes };
}

/** 섹션의 현재 본문 = 마지막 고쳐쓰기(replace) 블록부터 그 뒤 이어쓰기까지. 앞의 블록은 이력. */
export function sectionView(blocks: WikiBlock[]) {
  const sorted = [...blocks].sort((a, b) => a.rev - b.rev);
  let start = 0;
  sorted.forEach((b, i) => {
    if (b.op === "replace") start = i;
  });
  return { current: sorted.slice(start), history: sorted.slice(0, start), latestRev: sorted.at(-1)?.rev ?? 0 };
}

/** 위키 섹션 고쳐쓰기 — 섹션 전체를 새 본문으로. base_rev 는 그 섹션의 최신 블록 rev (비어 있으면 0). */
export async function reviseWikiSection(
  m: Member,
  via: string | null,
  input: { code: string; section: string; body_md: string; base_rev: number; source_codes?: string[] },
) {
  requireWriter(m);
  const place = await getPlaceRow(input.code);
  if (!place) throw new UserError(`현장 코드 ${input.code} 를 찾을 수 없습니다.`);
  const sections = SECTIONS[place.kind];
  if (!sections.includes(input.section) && input.section !== "기타")
    throw new UserError(`${KIND_LABEL[place.kind]} 위키 섹션은 다음 중 하나입니다: ${sections.join(", ")}, 기타`);
  if (!input.body_md.trim()) throw new UserError("본문이 비었습니다.");
  const { sourceIds, sCodes } = await linkWikiSources(m, place.code, input.source_codes, input.body_md);
  const res = await db().rpc("revise_wiki", {
    p_code: place.code,
    p_section: input.section,
    p_body: input.body_md,
    p_source_ids: sourceIds,
    p_author: m.id,
    p_via: via,
    p_base_rev: input.base_rev,
  });
  if (res.error) {
    const c = /SECTION_CONFLICT:(\d+)/.exec(res.error.message);
    if (c) throw new UserError(`그 사이 다른 사람이 '${input.section}' 섹션을 고쳤습니다 (최신 rev ${c[1]}). 최신 내용을 다시 불러와 합친 뒤 base_rev=${c[1]} 로 보내세요.`);
    throw new Error(res.error.message);
  }
  const block = res.data as WikiBlock;
  await audit(m, via, "revise_wiki_section", { code: place.code, section: input.section, source_codes: sCodes }, { rev: block.rev });
  return { block, place };
}

export async function myRecent(m: Member) {
  const rows = check(
    await db().from("audit_log").select("tool,args,result,at").eq("actor", m.id).order("at", { ascending: false }).limit(10),
  ) as { tool: string; args: Record<string, unknown>; result: Record<string, unknown>; at: string }[];
  return rows;
}

// ───────── 사례집 글 ─────────

export type ArticleType = "market" | "case" | "field" | "brief";
export type ArticleStatus = "draft" | "review" | "published";

export const ARTICLE_TYPE_LABEL: Record<ArticleType, string> = {
  market: "시장조사",
  case: "사례조사",
  field: "현장노트",
  brief: "브리프",
};
export const ARTICLE_STATUS_LABEL: Record<ArticleStatus, string> = {
  draft: "초안",
  review: "검토 중",
  published: "발행",
};

// 스타일가이드 03 · 용도 분류 (차트 / 태그). 순서 고정: 주거 → 지원·주차
export const USES = ["res", "off", "ret", "htl", "civ", "sup"] as const;
export type Use = (typeof USES)[number];
export const USE_LABEL: Record<Use, string> = {
  res: "주거",
  off: "오피스",
  ret: "리테일",
  htl: "호텔·숙박",
  civ: "문화·공공",
  sup: "지원·주차",
};
export type Scope = "domestic" | "overseas";
export const SCOPE_LABEL: Record<Scope, string> = { domestic: "국내", overseas: "해외" };

export type Article = {
  id: number;
  type: ArticleType;
  uses: Use[];
  scope: Scope | null;
  title: string;
  dek: string | null;
  cover_url: string | null;
  body_md: string;
  place_codes: string[];
  source_ids: number[];
  status: ArticleStatus;
  authors: string[];
  editors: string[];
  created_by: string | null;
  rev: number;
  published_at: string | null;
  published_by: string | null;
  created_at: string;
  updated_at: string;
};

export const SOURCE_CITE_RE = /\[(S-\d{6})\]/g;

/** 본문의 [S-000012] 인용 + 명시한 코드를 합쳐 자료 id 로 바꾼다. 없는 코드는 오류. */
async function resolveSources(body: string | undefined, codes: string[] | undefined): Promise<number[]> {
  const all = new Set((codes ?? []).map((c) => c.trim().toUpperCase()));
  for (const m of (body ?? "").matchAll(SOURCE_CITE_RE)) all.add(m[1]);
  const list = [...all];
  if (!list.length) return [];
  const rows = check(await db().from("sources").select("id,code").in("code", list)) as { id: number; code: string }[];
  const missing = list.filter((c) => !rows.some((r) => r.code === c));
  if (missing.length) throw new UserError(`없는 자료 코드: ${missing.join(", ")}. add_source 로 먼저 넣으세요.`);
  return rows.map((r) => r.id);
}

function checkCover(url?: string) {
  if (url && !/^(https:\/\/|\/media\/)/i.test(url)) throw new UserError("cover_url 은 https:// 이미지 주소나 사이트에 올린 이미지 주소(/media/…)여야 합니다.");
}

export async function draftArticle(
  m: Member,
  via: string | null,
  input: {
    type: ArticleType;
    title: string;
    dek?: string;
    body_md: string;
    codes?: string[];
    source_codes?: string[];
    cover_url?: string;
    uses?: Use[];
    scope?: Scope;
  },
) {
  requireWriter(m);
  checkCover(input.cover_url);
  const checked = assertGuide(input.type, input.body_md);
  const codes = input.codes?.length ? await assertCodes(input.codes) : [];
  const sourceIds = await resolveSources(input.body_md, input.source_codes);
  const row = check(
    await db()
      .from("articles")
      .insert({
        type: input.type,
        title: input.title,
        dek: input.dek ?? null,
        body_md: input.body_md,
        cover_url: input.cover_url ?? null,
        uses: sortUses(input.uses ?? []),
        scope: input.scope ?? null,
        place_codes: codes,
        source_ids: sourceIds,
        authors: [m.id],
        created_by: m.id,
      })
      .select("*")
      .single(),
  ) as Article;
  await audit(m, via, "draft_article", { type: input.type, title: input.title, codes }, { id: row.id });
  return { ...row, warnings: checked.warnings };
}

/** 작성 가이드 목차 검사 — 빠진 제목이 있으면 거절, 형식 실수는 경고로 돌려준다. */
function assertGuide(type: ArticleType, body: string) {
  const r = checkArticle(type, body);
  if (r.errors.length) throw new UserError(r.errors.join("\n"));
  return r;
}

export async function getArticle(id: number): Promise<Article | null> {
  return check(await db().from("articles").select("*").eq("id", id).maybeSingle()) as Article | null;
}

function sortUses(u: Use[]): Use[] {
  return USES.filter((x) => u.includes(x));
}

export async function listArticles(opts: { status?: ArticleStatus[]; type?: ArticleType; limit?: number } = {}) {
  let q = db().from("articles").select("*").order("updated_at", { ascending: false }).limit(opts.limit ?? 50);
  if (opts.status?.length) q = q.in("status", opts.status);
  if (opts.type) q = q.eq("type", opts.type);
  return check(await q) as Article[];
}

export type PublicFilter = { type?: ArticleType; scope?: Scope; use?: Use; q?: string };

/** 사례집 목록 (발행된 글만, 발행일 최신순, 페이지 단위) */
export async function listPublished(f: PublicFilter, page = 1, perPage = 20) {
  let q = db()
    .from("articles")
    .select("id,type,uses,scope,title,dek,cover_url,body_md,published_at,updated_at", { count: "exact" })
    .eq("status", "published")
    .order("published_at", { ascending: false })
    .range((page - 1) * perPage, page * perPage - 1);
  if (f.type) q = q.eq("type", f.type);
  if (f.scope) q = q.eq("scope", f.scope);
  if (f.use) q = q.contains("uses", [f.use]);
  if (f.q) q = q.ilike("title", `%${f.q.replace(/[%_,()]/g, "")}%`);
  const res = await q;
  if (res.error) throw new Error(res.error.message);
  return { rows: (res.data ?? []) as unknown as Article[], total: res.count ?? 0 };
}

/** 왼쪽 메뉴 숫자 */
export async function publishedCounts() {
  const rows = check(await db().from("articles").select("type,scope,uses").eq("status", "published")) as Pick<Article, "type" | "scope" | "uses">[];
  const c = { all: rows.length, scope: {} as Record<string, number>, type: {} as Record<string, number>, use: {} as Record<string, number> };
  for (const r of rows) {
    c.type[r.type] = (c.type[r.type] ?? 0) + 1;
    if (r.scope) c.scope[r.scope] = (c.scope[r.scope] ?? 0) + 1;
    for (const u of r.uses) c.use[u] = (c.use[u] ?? 0) + 1;
  }
  return c;
}

export async function updateArticle(
  m: Member,
  via: string | null,
  input: {
    id: number;
    base_rev: number;
    title?: string;
    dek?: string;
    body_md?: string;
    cover_url?: string;
    codes?: string[];
    source_codes?: string[];
    uses?: Use[];
    scope?: Scope;
    note?: string;
  },
) {
  requireWriter(m);
  checkCover(input.cover_url);
  const codes = input.codes ? await assertCodes(input.codes) : null;
  let sourceIds: number[] | null = null;
  let warnings: string[] = [];
  const cur = await getArticle(input.id);
  if (!cur) throw new UserError(`글 #${input.id} 이 없습니다.`);
  // 에디터로 기록하는 경우: 편집 권한자가 남의 글이나 검토 중 · 발행된 글을 고칠 때 (내 초안은 작성자로)
  const asEditor = m.role === "editor" && (cur.status !== "draft" || !cur.authors.includes(m.id));
  if (input.body_md !== undefined || input.source_codes) {
    if (input.body_md !== undefined) warnings = assertGuide(cur.type, input.body_md).warnings;
    const ids = await resolveSources(input.body_md ?? cur.body_md, input.source_codes);
    sourceIds = [...new Set([...cur.source_ids, ...ids])];
  }
  const res = await db().rpc("update_article", {
    p_id: input.id,
    p_base_rev: input.base_rev,
    p_title: input.title ?? null,
    p_dek: input.dek ?? null,
    p_body: input.body_md ?? null,
    p_cover: input.cover_url ?? null,
    p_place_codes: codes,
    p_source_ids: sourceIds,
    p_editor: m.id,
    p_via: via,
    p_note: input.note ?? null,
    p_uses: input.uses ? sortUses(input.uses) : null,
    p_scope: input.scope ?? null,
    p_as_editor: asEditor,
  });
  if (res.error) {
    const msg = res.error.message;
    if (msg.includes("ARTICLE_NOT_FOUND")) throw new UserError(`글 #${input.id} 이 없습니다.`);
    const locked = /ARTICLE_LOCKED:(\w+)/.exec(msg);
    if (locked)
      throw new UserError(
        locked[1] === "review"
          ? "검토 중인 글은 에디터만 고칠 수 있습니다. 직접 고치려면 먼저 회수(withdraw)하세요."
          : "발행된 글은 에디터만 고칠 수 있습니다.",
      );
    const conflict = /REV_CONFLICT:(\d+)/.exec(msg);
    if (conflict) {
      const cur = await getArticle(input.id);
      throw new UserError(
        `다른 사람이 먼저 고쳤습니다 (현재 rev ${conflict[1]}, 보낸 base_rev ${input.base_rev}). 아래 최신 본문에 네 수정을 합쳐서 base_rev=${conflict[1]} 로 다시 보내라.\n\n---\n# ${cur?.title}\n${cur?.dek ?? ""}\n\n${cur?.body_md}`,
      );
    }
    throw new Error(msg);
  }
  const row = res.data as Article;
  await audit(m, via, "update_article", { id: input.id, base_rev: input.base_rev, note: input.note }, { rev: row.rev });
  // 에디터가 남의 글(검토 중 · 발행)을 고치면 흐름 기록에 남긴다
  if (m.role === "editor" && row.status !== "draft") await addNoteRow(row.id, m.id, "edit", input.note ?? null, row.rev);
  return { ...row, warnings };
}

// ───────── 작성자 → 에디터 흐름 ─────────
// 초안 ─(작성자: 검토 요청)→ 검토 중 ─(에디터: 발행)→ 발행
//   ↑ (작성자: 회수 / 에디터: 수정 요청 + 메모)       │ (에디터: 발행 내림)
//   └──────────────────────────────────────────────────┘
// 에디터는 검토 중 · 발행 상태에서도 본문을 바로 고칠 수 있다.

export type FlowAction = "submit" | "withdraw" | "request_changes" | "publish" | "unpublish";
export const FLOW_LABEL: Record<FlowAction, string> = {
  submit: "검토 요청",
  withdraw: "회수",
  request_changes: "수정 요청",
  publish: "발행",
  unpublish: "발행 내림",
};
export type NoteKind = FlowAction | "note" | "edit";
export const NOTE_LABEL: Record<NoteKind, string> = { ...FLOW_LABEL, note: "메모", edit: "에디터 수정" };

export type ArticleNote = { id: number; article_id: number; author_id: string | null; kind: NoteKind; body: string | null; rev: number | null; created_at: string };

async function addNoteRow(articleId: number, authorId: string, kind: NoteKind, body: string | null, rev: number | null) {
  check(await db().from("article_notes").insert({ article_id: articleId, author_id: authorId, kind, body: body?.trim() || null, rev }));
}

/** 지금 이 사람이 이 글에 할 수 있는 흐름 동작 */
export function allowedActions(m: Member | null, a: Pick<Article, "status" | "authors">): FlowAction[] {
  if (!m || m.role === "viewer") return [];
  const ed = m.role === "editor";
  const mine = a.authors.includes(m.id);
  const out: FlowAction[] = [];
  if (a.status === "draft") {
    out.push("submit");
    if (ed) out.push("publish");
  } else if (a.status === "review") {
    if (ed) out.push("publish", "request_changes");
    if (mine || ed) out.push("withdraw");
  } else if (ed) out.push("unpublish");
  return out;
}

/** 본문을 고칠 수 있나: 작성 권한은 초안만, 에디터는 언제나 */
export function canEdit(m: Member | null, a: Pick<Article, "status">) {
  if (!m || m.role === "viewer") return false;
  return m.role === "editor" || a.status === "draft";
}

export async function articleFlow(m: Member, via: string | null, id: number, action: FlowAction, memo?: string) {
  const cur = await getArticle(id);
  if (!cur) throw new UserError(`글 #${id} 이 없습니다.`);
  if (!allowedActions(m, cur).includes(action))
    throw new UserError(`지금 상태(${ARTICLE_STATUS_LABEL[cur.status]})에서 '${FLOW_LABEL[action]}' 은(는) 할 수 없습니다.${m.role !== "editor" && ["publish", "request_changes", "unpublish"].includes(action) ? " 에디터(편집 권한)만 할 수 있습니다." : ""}`);
  if (action === "request_changes" && !memo?.trim()) throw new UserError("수정 요청에는 무엇을 고쳐야 하는지 메모를 남겨 주세요.");
  if (action === "submit" || action === "publish") assertGuide(cur.type, cur.body_md);

  const next: ArticleStatus = action === "submit" ? "review" : action === "publish" ? "published" : "draft";
  const patch: Record<string, unknown> = { status: next, updated_at: new Date().toISOString() };
  if (action === "publish") {
    patch.published_at = cur.published_at ?? new Date().toISOString();
    patch.published_by = m.id;
  }
  const row = check(await db().from("articles").update(patch).eq("id", id).select("*").single()) as Article;
  await addNoteRow(id, m.id, action, memo ?? null, row.rev);
  await audit(m, via, `article_${action}`, { id, memo }, { status: next });
  return row;
}

/** MCP submit_for_review 호환 */
export async function setArticleStatus(m: Member, via: string | null, id: number, status: ArticleStatus) {
  const action: FlowAction = status === "review" ? "submit" : status === "published" ? "publish" : "unpublish";
  return articleFlow(m, via, id, action);
}

export async function addArticleNote(m: Member, id: number, body: string) {
  if (m.role === "viewer") throw new UserError("열람 권한으로는 메모를 남길 수 없습니다.");
  if (!body.trim()) throw new UserError("메모 내용을 적어 주세요.");
  const cur = await getArticle(id);
  if (!cur) throw new UserError(`글 #${id} 이 없습니다.`);
  await addNoteRow(id, m.id, "note", body, cur.rev);
}

export async function listArticleNotes(id: number) {
  return check(await db().from("article_notes").select("*").eq("article_id", id).order("created_at")) as ArticleNote[];
}

export type ArticleRev = { id: number; article_id: number; rev: number; title: string; dek: string | null; body_md: string; editor_id: string | null; via: string | null; note: string | null; created_at: string };

/** 이전 판 목록. article_revs.rev = 덮어쓰기 전 판 번호, editor_id = 그 판을 덮어쓴 사람 */
export async function listArticleRevs(id: number) {
  return check(await db().from("article_revs").select("*").eq("article_id", id).order("rev", { ascending: false })) as ArticleRev[];
}

export async function sourcesByIds(ids: number[]) {
  if (!ids.length) return [] as Source[];
  return check(await db().from("sources").select("*").in("id", ids)) as Source[];
}

export async function placesByCodes(codes: string[]) {
  if (!codes.length) return [] as Place[];
  return check(await db().from("places").select("*").in("code", codes)) as Place[];
}

export { memberNames };
