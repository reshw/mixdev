/**
 * 글 유형별 작성 가이드 — MCP 로 글을 쓰는 모든 Claude 가 같은 목차 · 같은 표로 쓰게 하는 장치.
 *
 * 원본: 복합사업팀 "복합개발사례 1P 보고서 작성 가이드라인" (예시: 디에트르 퍼스티지, 기준일 2026.08.27).
 * 페이지(1P/2P/3P) 배치는 버리고, 웹에서 위에서 아래로 스크롤해 읽는 위키 문서 순서로 옮겼다.
 *
 * - CASE_OUTLINE 의 ## / ### 제목은 글마다 똑같이 쓴다 → 사례끼리 같은 자리에서 비교된다.
 * - 자료가 없는 칸은 지우지 말고 "(자료 없음)" 이라고 남긴다 → 빈칸이 보여야 다음 사람이 채운다.
 * - checkArticle() 가 draft/update 때 목차를 검사한다 (없으면 거절, 형식 실수는 경고).
 */

import type { ArticleType } from "./core";

type Heading = { h: 2 | 3; title: string; guide: string };

/** 사례조사 글의 고정 목차. 순서도 이대로. */
export const CASE_OUTLINE: Heading[] = [
  {
    h: 2,
    title: "개요",
    guide:
      "첫 줄에 이 사례가 어떤 단지인지 한두 문장(위치 · 용도 구성 · 상업시설 판매방식). 그 아래 '항목 | 내용' 2열 표로 기본정보를 적는다. 행: 위치(지번 · 법정동 · 블록명) / 대지면적(㎡와 평 병기) / 지역지구(용도지역 · 계획구역) / 규모(전체 층수, 동별 최고층, 비주거 용도별 층 범위) / 세대수(총계 = 아파트 세대 + 오피스텔 실, 타입별) / 주차(총 대수 + 용도별) / 시행 · 시공(브랜드) / 상업시설 브랜드(컨셉 문구) / 사용승인일. 조감도 · 위치도가 있으면 표 아래 이미지로.",
  },
  {
    h: 3,
    title: "면적 · 용적률",
    guide:
      "표 A. 열: 구분 | 공동주택 | 오피스텔 | 업무시설 | 판매시설 | 문화집회 | 합계 (해당 없는 용도는 열을 빼지 말고 '-'). 행: 지상(평) / 지하(평) / 합계(평) / 합계(㎡) / 연면적 비율 / 용적률 / 용적률 비율. 표 아래 한 줄: 건폐율 법정 · 계획, 주택 용적률 상한.",
  },
  {
    h: 3,
    title: "택지 공급 · 낙찰",
    guide:
      "표 B. 같은 지구에서 함께 매각된 블록을 시점 역순으로, 대상 블록은 '(대상)' 표시. 열: 시점 | 블록 | 면적(평) | 공급 평단가 | 공급 택지금액 | 공급 용적률평단가 | 낙찰 평단가 | 낙찰 택지금액 | 낙찰 용적률평단가 | 낙찰률. 금액 단위(천원 등)를 표 위에 적는다. 평단가 = 택지금액 ÷ 면적이 맞는지 확인.",
  },
  {
    h: 2,
    title: "시설현황",
    guide: "아래 하위 항목 순서대로. 첫 줄은 비워 두지 말고 시설 구성을 한 문장으로.",
  },
  {
    h: 3,
    title: "용도별 공급 · 운영",
    guide:
      "주거 → 오피스텔 → 업무 → 상업 순서로 용도마다 한 덩어리. 각 용도는 '공급(분양 · 청약) → 운영(입주 · 임대) → 이슈' 순. 아파트: 청약일, 평균경쟁률, 규제(전매 · 거주의무), 분양가 vs 당시 주변시세, 사용승인일. 오피스텔: 청약일, 경쟁률, 현재 분양률 · 임대율, 분쟁. 업무시설: 임차인 · 기간 · 인도일 · 입주일, 상주인원, 보증금 · 임대료 · 인상률 · 렌트프리 · TI, 평당 환산 + 권역 시세 비교, 매각 여부 · 가격(기준면적 명시) · 매수자. 판매시설: 판매방식(분양형 / 보유형).",
  },
  {
    h: 3,
    title: "상업시설 분양전략",
    guide:
      "'시점 | 조건' 표로 시간순. 혜택 종류(이자지원 · 수익률보장 · 렌트프리)와 대상 범위(전 호실 / 일부 호실)를 꼭 적는다. 보유형이면 임대 조건 변화를 같은 방식으로.",
  },
  {
    h: 3,
    title: "층별 현황",
    guide:
      "표 C. 열: 층 | 호실수 | 전용(㎡) | 전용(평) | 계약(㎡) | 계약(평) | 전용률 | 분양가(전용평당). 마지막 행 합계. 계약(평) 합계가 표 A 의 판매시설 연면적과 맞는지 확인.",
  },
  {
    h: 3,
    title: "앵커테넌트",
    guide:
      "첫 줄에 선임대 · 앵커 면적 비중을 분모와 함께(예: 판매시설 전용면적 대비 37%). 표 열: 테넌트 | 형태(가맹 / 임대) | 전용(평) | 출점비 · 보증금 | 임대료 · 운영수익 | 월매출 | 분양가 대비 수익률. 표 아래 한 줄: 가맹과 임대의 수익률 산식.",
  },
  {
    h: 3,
    title: "업종 구성",
    guide:
      "표 위 한 줄 요약: 업종별 비중(전용평 기준, 합계 100%). 표 D 열: 층 | 전체 호실/평 | 업종1 | 업종2 | … | 공실, 칸마다 '호실 / 전용평'. 표 C 와 전용평 합계가 같아야 한다.",
  },
  {
    h: 3,
    title: "시행사 운영역량",
    guide:
      "상업시설 전담 조직의 연혁 · 인원 · 업무범위, 직영 보유 · 운영하는 대규모점포와 테넌트, 분양형인지 보유운영형인지와 당사 모델과의 차이.",
  },
  {
    h: 2,
    title: "도면 · 사진",
    guide:
      "배치도 → 층별 조닝(앵커 위치) → 상층부 용도 순으로 이미지와 한 줄 설명. 현장사진은 원경 → 중정 · 야경 → 앵커 파사드 → 게이트 · 가로 → 1층 F&B 가로 → 인근 상가 순. 이미지가 없으면 '(자료 없음)'.",
  },
  {
    h: 2,
    title: "주변 상권",
    guide:
      "첫 줄에 상권 위계(① > ② > ③ > ④)와 대상 단지가 몇 순위인지. 표 열: 위계 | 상권 | 대표 단지 | 임대료(만원/전용평) | 1층 환산가(백만원) | 분양가 → 환산가. 대상 단지 행은 '(대상)'. 표 아래 한 줄: 대상 단지 환산가가 상권 평균보다 높은지 낮은지.",
  },
  {
    h: 2,
    title: "MD전략 및 시사점",
    guide:
      "번호 4줄 내외, 순서 고정: 1. 수요 근거(주거 세대 · 업무 상주인구 등 고정수요) 2. 입지 · 외부 유입요인 3. MD 조합의 차별점 4. 판매전략과 리스크 — 분양형/보유형을 당사 보유운영 모델과 대비. 마지막 줄에 당사가 검토할 포인트를 괄호로 남긴다. 예: (호실 통합에 따른 수분양자 대출조건 확인 필요)",
  },
];

/** 모든 글 유형에 공통인 작성 원칙. */
export const WRITING_RULES = `작성 원칙
- 수치는 출처 성격을 붙인다: 확정치는 그대로, 추정치는 '(추정)', 예측치는 '(예상)'.
- 단가는 기준면적을 밝힌다: 전용평당인지, 계약 · 연면적평당인지.
- 면적은 ㎡ 와 평을 같이 적는다. 평 = ㎡ × 0.3025.
- 날짜는 YYYY.MM 또는 YYYY.MM.DD 로, 사건과 짝을 지어 쓴다.
- 임대료 · 매각가에는 권역 시세나 주변 상권 비교를 한 줄 붙인다.
- 단위를 섞지 않는다: 아파트는 '세대', 오피스텔은 '실'.
- 근거는 문장 · 표 끝에 [S-000012] 형식으로 단다. 웹에서 각주가 된다.
- 자료 사이 수치가 다르면 하나를 고르지 말고 둘 다 적고 '(자료 간 상이, 확인 필요)'.
- 문장은 짧게, 개조식(글머리표 · 표)을 우선한다. 수필처럼 풀어 쓰지 않는다.`;

/** 제출 전 점검표 — 응답에도 붙여 Claude 가 스스로 확인하게 한다. */
export const CASE_CHECKLIST = `제출 전 점검
- 기준일자와 본문의 '현재' 시점이 맞는가
- 표 A 용도별 합계 = 연면적 총계인가
- 표 B 평단가 = 택지금액 ÷ 면적인가
- 표 C · D 전용평 합계가 같은가, 업종 구성비 합이 100% 인가
- 앵커 면적 비중의 분모, 평당 매각가 · 임대료의 기준면적이 적혀 있는가
- '분양가 대비 수익률' 산식이 테넌트끼리 같은가 (다르면 각주)
- 오타 · 중복 기호(%% 등)가 없는가`;

export const GUIDE_TYPES = ["case"] as const satisfies readonly ArticleType[];

function outlineMd(outline: Heading[]) {
  return outline.map((s) => `${"#".repeat(s.h)} ${s.title}\n${s.guide}`).join("\n\n");
}

/** writing_guide 도구 · /사례조사 프롬프트가 돌려주는 전문. */
export function guideText(type: ArticleType): string {
  if (type !== "case") {
    return `${WRITING_RULES}\n\n(이 글 유형은 아직 고정 목차가 없습니다. ## 소제목으로 나눠 쓰세요.)`;
  }
  return [
    "# 사례조사 작성 가이드",
    "모든 사례조사는 아래 목차를 그대로 쓴다. 제목 문구 · 순서 · 표의 열을 바꾸지 않는다 — 그래야 어느 현장을 조사하든 같은 자리에서 비교된다.",
    "자료가 없는 항목도 제목은 남기고 본문에 '(자료 없음)' 이라고 적는다. 표의 빈칸은 '-'.",
    "제목(title)은 '사업명(브랜드)', dek 는 '지역 신도시 블록 · 단지유형 · 상업시설 브랜드 · 기준일자 YYYY.MM.DD' 한 줄.",
    "",
    "## 목차와 칸별 작성 기준",
    outlineMd(CASE_OUTLINE),
    "",
    WRITING_RULES,
    "",
    CASE_CHECKLIST,
    "",
    "## 쓰는 순서",
    "1. get_place 로 위키와 연결 자료를 모두 읽는다. 위키에 없는 숫자는 자료(get_source)에서 찾는다.",
    "2. 위 목차 뼈대를 먼저 만들고 칸을 채운다. 모르는 칸은 '(자료 없음)'.",
    "3. 점검표를 스스로 확인한 뒤 draft_article(type=case) 로 올린다. 서버가 목차를 검사해 빠진 제목이 있으면 거절한다.",
  ].join("\n");
}

export type CheckResult = { errors: string[]; warnings: string[] };

const norm = (s: string) => s.replace(/\s+/g, "").replace(/[·∙•]/g, "·").toLowerCase();

/** 본문 목차 · 형식 검사. errors 가 있으면 저장하지 않는다. */
export function checkArticle(type: ArticleType, body: string): CheckResult {
  const errors: string[] = [];
  const warnings: string[] = [];

  if (/%%/.test(body)) warnings.push("'%%' 중복 기호가 있습니다.");
  if (/오피스텔[^\n|]{0,15}\d[\d,]*\s*세대/.test(body)) warnings.push("오피스텔은 '세대' 대신 '실' 로 씁니다.");

  if (type !== "case") return { errors, warnings };

  const found = [...body.matchAll(/^(#{2,3})\s+(.+?)\s*#*\s*$/gm)].map((m) => ({ h: m[1].length, title: norm(m[2]) }));
  const missing: string[] = [];
  let cursor = 0;
  let outOfOrder = false;
  for (const s of CASE_OUTLINE) {
    const idx = found.findIndex((f) => f.h === s.h && f.title === norm(s.title));
    if (idx < 0) missing.push(`${"#".repeat(s.h)} ${s.title}`);
    else {
      if (idx < cursor) outOfOrder = true;
      cursor = idx;
    }
  }
  if (missing.length) {
    errors.push(
      `사례조사 목차에서 빠진 제목이 있습니다: ${missing.join(" / ")}\n자료가 없으면 제목은 남기고 본문에 '(자료 없음)' 이라고 적으세요. writing_guide(type=case) 로 전체 목차를 확인할 수 있습니다.`,
    );
  } else if (outOfOrder) {
    errors.push(`사례조사 목차 순서가 다릅니다. 순서: ${CASE_OUTLINE.map((s) => s.title).join(" → ")}`);
  }

  const tableSections = ["면적 · 용적률", "택지 공급 · 낙찰", "층별 현황", "앵커테넌트", "업종 구성", "주변 상권"];
  for (const t of tableSections) {
    const sec = sectionBody(body, t);
    if (sec !== null && !/\(자료 없음\)/.test(sec) && !/^\s*\|.*\|\s*$/m.test(sec)) warnings.push(`'${t}' 에 표가 없습니다 (가이드는 표로 쓰게 되어 있음).`);
  }
  if (!/\[S-\d{6}\]/.test(body)) warnings.push("근거 자료 인용([S-000012])이 하나도 없습니다.");

  return { errors, warnings };
}

/** 제목 이름으로 그 섹션 본문(다음 같은 급 이상 제목 전까지)을 잘라낸다. */
function sectionBody(body: string, title: string): string | null {
  const lines = body.split("\n");
  const start = lines.findIndex((l) => /^#{2,3}\s/.test(l) && norm(l.replace(/^#+/, "")) === norm(title));
  if (start < 0) return null;
  const level = lines[start].match(/^#+/)![0].length;
  const out: string[] = [];
  for (let i = start + 1; i < lines.length; i++) {
    const m = lines[i].match(/^(#{1,6})\s/);
    if (m && m[1].length <= level) break;
    out.push(lines[i]);
  }
  return out.join("\n");
}
