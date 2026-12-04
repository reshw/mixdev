// 위키 문서 본문(마크다운 + 위키 문법)을 다루는 순수 함수들 — 서버 · 편집기 · MCP 가 같이 쓴다.
//
// 위키 문법 (마크다운 위에 얹은 것)
//   [[문서명]] · [[문서명|보일 글자]]   문서 링크 (없는 문서는 빨간 링크 → 누르면 새로 만들기)
//   [[분류:지식산업센터]]               분류 (본문엔 안 보이고 문서 맨 아래 분류 상자에 모인다)
//   [S-000012]                          자료 인용 → 각주
//   [* 설명]                            각주
//   ## 제목 / ### 소제목                목차 · 문단 번호(1. / 1.1.) · 문단 [편집]

export type Section = {
  /** 1부터. 0 은 첫 제목 전의 머리말 */
  index: number;
  level: number;
  title: string;
  /** 줄 번호: 제목 줄 ~ 다음 제목 전까지. 하위 문단은 따로 — 문단 편집으로 소제목이 통째로 지워지지 않게 */
  start: number;
  end: number;
};

const HEADING = /^(#{1,4})\s+(.+?)\s*#*\s*$/;
const FENCE = /^\s*(```|~~~)/;

/** 코드 블록 밖의 제목 줄을 차례로 */
export function listHeadings(md: string): { line: number; level: number; title: string }[] {
  const lines = md.replace(/\r\n/g, "\n").split("\n");
  const out: { line: number; level: number; title: string }[] = [];
  let fence = false;
  lines.forEach((l, i) => {
    if (FENCE.test(l)) fence = !fence;
    else if (!fence) {
      const m = HEADING.exec(l);
      if (m) out.push({ line: i, level: m[1].length, title: m[2] });
    }
  });
  return out;
}

export function listSections(md: string): Section[] {
  const total = md.replace(/\r\n/g, "\n").split("\n").length;
  const hs = listHeadings(md);
  return hs.map((h, k) => {
    const next = hs[k + 1];
    return { index: k + 1, level: h.level, title: h.title, start: h.line, end: next ? next.line : total };
  });
}

/** 문단 텍스트 (0 = 머리말). 없으면 null */
export function getSection(md: string, index: number): string | null {
  const lines = md.replace(/\r\n/g, "\n").split("\n");
  if (index === 0) {
    const first = listHeadings(md)[0];
    return lines.slice(0, first ? first.line : lines.length).join("\n");
  }
  const s = listSections(md).find((x) => x.index === index);
  return s ? lines.slice(s.start, s.end).join("\n") : null;
}

export function replaceSection(md: string, index: number, text: string): string {
  const lines = md.replace(/\r\n/g, "\n").split("\n");
  let start: number;
  let end: number;
  if (index === 0) {
    const first = listHeadings(md)[0];
    start = 0;
    end = first ? first.line : lines.length;
  } else {
    const s = listSections(md).find((x) => x.index === index);
    if (!s) throw new Error("SECTION_NOT_FOUND");
    start = s.start;
    end = s.end;
  }
  let body = text.replace(/\r\n/g, "\n").replace(/\n+$/, "");
  // 다음 문단과 붙지 않게 빈 줄 하나
  if (end < lines.length && body) body += "\n";
  return normalizeBody([...lines.slice(0, start), ...(body ? body.split("\n") : []), ...lines.slice(end)].join("\n"));
}

export function normalizeBody(md: string): string {
  return md.replace(/\r\n/g, "\n").replace(/[ \t]+$/gm, "").replace(/\n{3,}/g, "\n\n").trim() + "\n";
}

// ───────── 제목 · 주소 ─────────

export const NS = ["틀", "분류", "자료", "도움말"] as const;
export type Namespace = (typeof NS)[number] | "";

export function namespaceOf(title: string): Namespace {
  const m = /^([^:]+):/.exec(title);
  return m && (NS as readonly string[]).includes(m[1]) ? (m[1] as Namespace) : "";
}

/** 제목 다듬기 + 검사. 문제가 있으면 이유 문자열을 던진다 */
export function cleanTitle(raw: string): string {
  const t = raw.replace(/[\s ]+/g, " ").trim().replace(/_/g, " ");
  if (!t) throw new Error("문서 제목이 비었습니다.");
  if (t.length > 100) throw new Error("문서 제목은 100자 이하로 해 주세요.");
  if (/[[\]{}|#<>]/.test(t)) throw new Error("문서 제목에는 [ ] { } | # < > 를 쓸 수 없습니다.");
  if (t.startsWith("/") || t.endsWith("/") || t.includes("//")) throw new Error("문서 제목의 / 위치가 이상합니다.");
  return t;
}

/** /w/과천 펜타원/상가 처럼 — 하위 문서(/)는 그대로 두고 나머지만 인코딩 */
export function docPath(title: string, base = "/w"): string {
  return `${base}/${title
    .split("/")
    .map((p) => encodeURIComponent(p).replace(/%3A/gi, ":"))
    .join("/")}`;
}

export function titleFromParams(parts: string[]): string {
  return parts.map((p) => decodeURIComponent(p)).join("/");
}

// ───────── 링크 · 분류 · 인용 뽑기 ─────────

export const LINK_RE = /\[\[([^\[\]|\n]+?)(?:\|([^\[\]\n]+?))?\]\]/g;
export const CITE_RE = /\[(S-\d{6})\]/g;

/** 코드 블록 밖 줄에만 fn 적용 */
export function mapOutsideFences(md: string, fn: (line: string) => string): string {
  let fence = false;
  return md
    .replace(/\r\n/g, "\n")
    .split("\n")
    .map((l) => {
      if (FENCE.test(l)) {
        fence = !fence;
        return l;
      }
      return fence ? l : fn(l);
    })
    .join("\n");
}

export function extractRefs(md: string): { links: string[]; categories: string[]; sources: string[] } {
  const links = new Set<string>();
  const categories = new Set<string>();
  const sources = new Set<string>();
  mapOutsideFences(md, (l) => {
    for (const m of l.matchAll(LINK_RE)) {
      const target = m[1].trim();
      if (/^분류:/.test(target)) categories.add(target.replace(/^분류:\s*/, "").trim());
      else links.add(target.split("#")[0].trim());
    }
    for (const m of l.matchAll(CITE_RE)) sources.add(m[1]);
    return l;
  });
  return { links: [...links].filter(Boolean), categories: [...categories].filter(Boolean), sources: [...sources] };
}

/** 한국시간 "YYYY-MM-DD HH:mm" (DB 는 UTC) */
export function kst(iso: string): string {
  const d = new Date(new Date(iso).getTime() + 9 * 3600 * 1000);
  return d.toISOString().slice(0, 16).replace("T", " ");
}
