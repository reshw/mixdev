// 한 번만 돌리는 이전 스크립트 (2026-12-03): 섹션 블록 위키 + 사례집 글 → 나무위키식 문서.
//   npx tsx --env-file=.env.local scripts/migrate-to-wiki.mts
// - 틀:사례조사 · 틀:분석현장 · 틀:시장조사 를 만든다 (사례조사는 lib/guides.ts 의 글 목차에서).
// - 현장마다 문서 하나: r1 = 섹션 블록을 합친 것(블록 작성자), r2 = 사례집 글 본문(글 작성자) — 둘 다 역사에 남는다.
// - 이미 있는 문서는 건드리지 않는다. 옛 표(wiki_blocks · articles)는 지우지 않는다.
import type { Member } from "../lib/auth.ts";
import { db } from "../lib/db.ts";
import { CASE_OUTLINE } from "../lib/guides.ts";
import { getDocByTitle, saveDoc } from "../lib/wiki.ts";

const HINT: Record<string, string> = {
  개요: "위치(지번 · 블록) · 대지면적 · 지역지구 · 규모 · 세대수 · 주차 · 시행/시공 · 상업시설 브랜드 · 사용승인일을 '항목 | 내용' 표로.",
  "면적 · 용적률": "용도별 지상/지하 연면적과 비율, 건폐율 · 용적률(법정 · 계획).",
  "택지 공급 · 낙찰": "택지 공급 시점 · 면적 · 공급가 · 낙찰가 · 낙찰률, 같은 지구 다른 블록과 비교.",
  시설현황: "동 · 용도 구성을 한두 문장으로.",
  "용도별 공급 · 운영": "용도마다 공급(분양 · 청약) → 운영(입주 · 임대 · 매각) → 이슈.",
  "상업시설 분양전략": "분양 조건(이자지원 · 수익보장 · 렌트프리)의 시점별 변화를 '시점 | 조건' 표로.",
  "층별 현황": "층 | 호실수 | 전용 | 계약 | 전용률 | 분양가 표.",
  앵커테넌트: "앵커별 형태(가맹/임대) · 면적 · 임대조건 · 매출 · 수익률, 앵커 면적 비중(분모 명시).",
  "업종 구성": "층별 · 업종별 호실과 면적, 공실.",
  "시행사 운영역량": "상업시설 전담 조직 · 운영 경험 · 분양형/보유운영형.",
  "도면 · 사진": "배치도 · 층별 조닝 · 현장사진과 한 줄 설명.",
  "주변 상권": "상권 위계, 주변 임대료 · 분양가 비교, 배후수요.",
  "MD전략 및 시사점": "수요 근거 · 입지 · MD 차별점 · 판매전략과 리스크, 당사 검토 포인트.",
};

const NOTE = (what: string) =>
  `> 틀 설명: ${what} 새 문서를 만들 때 이 목차로 시작합니다. 목차는 출발점일 뿐이니 문서에 맞게 제목을 더하고 빼고 순서를 바꿔도 됩니다. (이 안내 줄은 새 문서에 들어가지 않습니다)\n\n`;

const TEMPLATES: Record<string, string> = {
  "틀:사례조사":
    NOTE("벤치마크 사례(복합개발 단지) 문서의 기본 목차.") +
    "이 사례가 어떤 단지인지 한두 문장 (위치 · 용도 구성 · 상업시설 판매방식). 기준일자 YYYY.MM.DD\n\n" +
    CASE_OUTLINE.map((h) => `${"#".repeat(h.h)} ${h.title}\n\n(작성 전) ${HINT[h.title] ?? ""}`).join("\n\n") +
    "\n\n[[분류:사례조사]]\n",
  "틀:분석현장":
    NOTE("우리가 검토하는 대상지 문서의 기본 목차.") +
    "대상지가 어디이고 무엇을 검토하는지 한두 문장.\n\n" +
    ["개요", "입지 · 접근성", "시장지표", "경쟁 · 공급", "사례 비교", "인허가 · 규제", "리스크", "미결사항", "타임라인"].map((t) => `## ${t}\n\n(작성 전)`).join("\n\n") +
    "\n\n[[분류:분석현장]]\n",
  "틀:시장조사":
    NOTE("특정 현장에 묶이지 않는 시장조사 주제 문서의 기본 목차.") +
    "이 주제를 한두 문장으로 요약.\n\n" +
    ["요약", "수요", "공급", "가격", "정책", "사례", "시사점"].map((t) => `## ${t}\n\n(작성 전)`).join("\n\n") +
    "\n\n[[분류:시장조사]]\n",
};

const KIND_CAT: Record<string, string> = { case: "사례조사", analysis: "분석현장", topic: "시장조사" };

type Row<T> = { data: T; error: { message: string } | null };
const ok = <T,>(r: Row<T>) => {
  if (r.error) throw new Error(r.error.message);
  return r.data;
};

const members = ok(await db().from("members").select("id,name,email,role")) as Member[];
const byId = new Map(members.map((m) => [m.id, m]));
const admin = members.find((m) => m.role === "editor")!;
const asEditor = (id: string | null | undefined): Member => {
  const m = (id && byId.get(id)) || admin;
  return { ...m, role: m.role === "viewer" ? "contributor" : m.role };
};

// 1) 틀
for (const [title, body] of Object.entries(TEMPLATES)) {
  if (await getDocByTitle(title)) {
    console.log("있음:", title);
    continue;
  }
  await saveDoc(admin, "migration", { title, baseRev: 0, body, summary: "기본 틀" });
  console.log("만듦:", title);
}

// 2) 현장 문서
const places = ok(await db().from("places").select("*").order("code")) as { code: string; kind: string; name: string; created_by: string | null }[];
const blocks = ok(await db().from("wiki_blocks").select("*").order("rev")) as { place_code: string; section: string; body_md: string; op: string; rev: number; author_id: string | null }[];
const articles = ok(await db().from("articles").select("id,title,dek,body_md,place_codes,authors,created_by,updated_at").not("title", "like", "[샘플]%").order("updated_at", { ascending: false })) as {
  id: number;
  title: string;
  dek: string | null;
  body_md: string;
  place_codes: string[];
  authors: string[];
  created_by: string | null;
}[];

const cite = (s: string) =>
  s
    .replace(/\((S-\d{6}(?:\s*,\s*S-\d{6})*)\)/g, (_m, list: string) => list.split(/\s*,\s*/).map((c) => `[${c}]`).join(""))
    .replace(/(?<!\[)(S-\d{6})(?!\])/g, "[$1]");

for (const p of places) {
  if (await getDocByTitle(p.name)) {
    console.log("있음:", p.name);
    continue;
  }
  const cat = `\n\n[[분류:${KIND_CAT[p.kind] ?? "기타"}]]\n`;

  // r1: 섹션 블록 합치기 (섹션마다 마지막 고쳐쓰기부터)
  const mine = blocks.filter((b) => b.place_code === p.code);
  const order = [...new Set(mine.map((b) => b.section))];
  const parts = order.map((sec) => {
    const bs = mine.filter((b) => b.section === sec);
    let start = 0;
    bs.forEach((b, i) => {
      if (b.op === "replace") start = i;
    });
    return `## ${sec}\n\n${bs.slice(start).map((b) => cite(b.body_md.trim())).join("\n\n")}`;
  });
  const firstAuthor = mine[0]?.author_id ?? p.created_by;
  const r1Body = (parts.length ? parts.join("\n\n") : "(아직 내용이 없습니다)") + cat;
  await saveDoc(asEditor(firstAuthor), "migration", { title: p.name, baseRev: 0, body: r1Body, code: p.code, summary: "현장 위키 섹션 블록을 문서 하나로 합침" });
  console.log("만듦:", p.name, p.code, "r1");

  // r2: 사례집 글이 있으면 그 본문으로 (가이드 목차로 정리된 판)
  // 글은 첫 번째 코드의 문서에만 (한 글이 사례 + 분석현장에 걸려 있어도 본문을 두 문서에 중복해 넣지 않는다)
  const a = articles.find((x) => x.place_codes[0] === p.code);
  if (a) {
    const lead = a.dek ? `${a.dek}\n\n` : "";
    const body = `${lead}${a.body_md.trim()}${cat}`;
    const editor = asEditor(a.authors.at(-1) ?? a.created_by);
    await saveDoc(editor, "migration", { title: p.name, baseRev: 1, body, summary: `사례집 글 #${a.id} '${a.title}' 를 문서 본문으로 옮김` });
    console.log("     r2 ← 사례집 글", a.id);
  }
}
console.log("끝");
