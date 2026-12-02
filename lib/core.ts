// 도메인 로직 1벌 — MCP · 웹 · (나중의) REST 가 모두 이것만 호출한다.
import { createHash } from "node:crypto";
import { db } from "./db";
import type { Member } from "./auth";

export type PlaceKind = "analysis" | "case" | "topic";

export const KIND_LABEL: Record<PlaceKind, string> = {
  analysis: "분석현장",
  case: "사례",
  topic: "주제",
};

export const SECTIONS: Record<PlaceKind, string[]> = {
  analysis: ["개요", "입지·접근성", "시장지표", "경쟁·공급", "사례비교", "인허가·규제", "리스크", "미결사항", "타임라인"],
  case: ["개요", "입지", "개발구조", "시설구성", "MD·테넌트", "운영성과", "시사점"],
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
