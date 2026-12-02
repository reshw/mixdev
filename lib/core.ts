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
  check(
    await db()
      .from("source_links")
      .upsert(codes.map((c) => ({ source_id: source.id, place_code: c, linked_by: m.id })), { ignoreDuplicates: true }),
  );
  await db().from("places").update({ updated_at: new Date().toISOString() }).in("code", codes);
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

  let sourceIds: number[] = [];
  const sCodes = [...new Set((input.source_codes ?? []).map((s) => s.trim().toUpperCase()))];
  if (sCodes.length) {
    const rows = check(await db().from("sources").select("id,code").in("code", sCodes)) as { id: number; code: string }[];
    const missing = sCodes.filter((c) => !rows.some((r) => r.code === c));
    if (missing.length) throw new UserError(`없는 자료 코드: ${missing.join(", ")}. add_source 로 먼저 넣으세요.`);
    sourceIds = rows.map((r) => r.id);
    // 인용한 자료가 이 현장에 아직 안 묶여 있으면 자동 연결
    check(
      await db()
        .from("source_links")
        .upsert(sourceIds.map((id) => ({ source_id: id, place_code: place.code, linked_by: m.id })), { ignoreDuplicates: true }),
    );
  }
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

export async function myRecent(m: Member) {
  const rows = check(
    await db().from("audit_log").select("tool,args,result,at").eq("actor", m.id).order("at", { ascending: false }).limit(10),
  ) as { tool: string; args: Record<string, unknown>; result: Record<string, unknown>; at: string }[];
  return rows;
}

// ───────── 웹진 글 ─────────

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
  review: "검토 요청",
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
  if (url && !/^https:\/\//i.test(url)) throw new UserError("cover_url 은 https:// 로 시작하는 이미지 주소여야 합니다.");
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

/** 공개 웹진 목록 (발행된 글만, 발행일 최신순, 페이지 단위) */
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
  if (input.body_md !== undefined || input.source_codes) {
    const cur = await getArticle(input.id);
    if (!cur) throw new UserError(`글 #${input.id} 이 없습니다.`);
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
  });
  if (res.error) {
    const msg = res.error.message;
    if (msg.includes("ARTICLE_NOT_FOUND")) throw new UserError(`글 #${input.id} 이 없습니다.`);
    if (msg.includes("ARTICLE_PUBLISHED")) throw new UserError("이미 발행된 글은 MCP 로 고칠 수 없습니다. 편집 권한자가 웹에서 발행을 내린 뒤 수정하세요.");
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
  return { ...row, warnings };
}

export async function setArticleStatus(m: Member, via: string | null, id: number, status: ArticleStatus) {
  const cur = await getArticle(id);
  if (!cur) throw new UserError(`글 #${id} 이 없습니다.`);
  if (status === "review") {
    requireWriter(m);
    if (cur.status !== "draft") throw new UserError(`지금 상태(${ARTICLE_STATUS_LABEL[cur.status]})에서는 검토 요청할 수 없습니다.`);
    assertGuide(cur.type, cur.body_md);
  } else {
    // 발행 · 발행 취소 · 초안으로 되돌리기는 편집 권한자만
    if (m.role !== "editor") throw new UserError("발행 · 발행 취소는 편집 권한자만 할 수 있습니다.");
  }
  const patch: Record<string, unknown> = { status, updated_at: new Date().toISOString() };
  if (status === "published") {
    patch.published_at = cur.published_at ?? new Date().toISOString();
    patch.published_by = m.id;
  }
  const row = check(await db().from("articles").update(patch).eq("id", id).select("*").single()) as Article;
  await audit(m, via, `article_${status}`, { id }, { status });
  return row;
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
