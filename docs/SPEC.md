# 복합사업팀 리서치 웹진 — 스펙 제안 (v0.1, 2026-12-02)

가칭 **MIX Lab** · 시장조사 · 사례조사를 사람과 AI(Claude 등)가 같이 쌓는 웹진 + 위키

---

## 1. 한 줄 정의

팀원 각자의 Claude(웹 · 데스크톱 · Claude Code)에 **MCP 커넥터 하나**를 붙이면,
"분석현장코드"를 기준으로 자료를 던져 넣고 → 자료가 현장별 **위키**로 누적되고 →
그중 정리된 것이 **웹진 글**로 발행된다. 웹(Vercel)은 읽고·검토·발행하는 곳, MCP/API 는 쓰는 곳.

## 2. 핵심 개념 — 3층 구조

```
 [자료 Source]  ──인용──▶  [위키 Wiki]  ──요약·편집──▶  [웹진 글 Article]
  원재료, 불변            현장/주제별 누적 정리         발행물, 사람이 승인
  누구나 추가             섹션 단위로 이어쓰기          draft → review → published
```

| 층 | 무엇 | 쓰는 방식 | 수정 |
|---|---|---|---|
| **Source (자료)** | URL, PDF, 사진, 메모, 보도자료, 통계표, 답사 기록 | MCP `add_source` 로 던짐 | 원본 불변 (메타·요약만 수정) |
| **Fact (지표)** | 임대료 · 공실률 · 분양가 · 세대수 등 숫자 | `add_facts` — 반드시 source 연결 | 새 값 추가 (as_of 기준 이력) |
| **Wiki (위키)** | 현장/주제별 살아있는 정리 문서 | `append_wiki` (이어쓰기) 기본 | 섹션 단위, 리비전 전부 보존 |
| **Article (웹진 글)** | 시장조사 리포트, 사례조사, 현장노트, 브리프 | `draft_article` → 웹에서 검토 · 발행 | 발행은 사람만 (MCP 불가) |

**원칙: 위키·글의 모든 주장은 source_id 를 달고 들어온다.** 출처 없는 문장은 "미확인"으로 표시.

## 3. 코드 체계 (팀 공용 언어)

서버가 발급하는 짧고 불변인 코드. 사람은 별칭으로 부르고, AI 끼리는 코드로 주고받는다.

| 종류 | 형식 | 예 | 의미 |
|---|---|---|---|
| 분석현장 | `A26-001` | A26-001 = "성수 오피스 부지" | 우리가 검토하는 대상지 |
| 사례(벤치마크) | `C26-014` | C26-014 = "○○ 복합몰" | 비교 · 참고 사례 |
| 주제 | `T-` + slug | `T-지산-수도권공급` | 현장에 안 묶이는 시장조사 |
| 자료 | `S-` + 6자리 | `S-000231` | 개별 자료 |

- 한 자료는 여러 코드에 동시에 연결 가능 (예: 사례 C26-014 자료가 A26-001 검토에도 쓰임).
- 현장 생성 시 주소 → PNU · 용도지역 · 대지면적을 자동 첨부 (기존 `bld-lookup` MCP 의 `search_address` · `land_info` 재사용 가능).

## 4. 시스템 구성

```
 팀원 Claude (웹/데스크톱/Code) ─┐
 ChatGPT 등 MCP 클라이언트 ──────┼─▶  Vercel: Next.js
 스크립트·엑셀 (REST) ───────────┘      ├ /api/mcp      MCP 서버 (Streamable HTTP, mcp-handler)
                                        ├ /api/v1/*     REST API (같은 도메인 로직 공유)
                                        ├ /             웹진 (ISR)
                                        └ /admin        검토 · 발행 큐
                                                 │
                                        Supabase: Postgres(+pgvector, FTS) · Storage(파일) · Auth
```

- **도메인 로직 1벌** (`lib/core`) 을 MCP 와 REST 가 같이 호출 → 동작이 갈라지지 않음.
- 스택은 기존 프로젝트와 동일 계열: Next.js 15 + Supabase.
- Vercel **Pro** 권장 (Hobby 는 비상업 용도 한정, 함수 시간 제한).

## 5. 데이터 모델 (요지)

```
places        code PK, kind(analysis|case), name, aliases[], address, pnu, region_code,
              use_type(오피스|리테일|주거|물류|복합…), status, owner_id, meta jsonb
topics        slug PK, title, description
sources       id, kind(url|pdf|image|note|table|transcript), title, url, file_path,
              content_md(추출본), summary, key_points[], published_at, collected_at,
              collected_by, via(client 이름), content_hash(중복방지), visibility, license_note
source_links  source_id, target_code   -- place / topic 다대다
facts         id, target_code, metric, value, unit, as_of, source_id, note, created_by
wiki_pages    target_code PK, sections jsonb 순서, current_rev
wiki_revs     id, target_code, section, op(append|replace), body_md, source_ids[],
              base_rev, author_id, via, created_at          -- append-only
articles      slug, type(market|case|field|brief), title, dek, cover, body_md,
              target_codes[], source_ids[], status(draft|review|published),
              authors[], rev, published_at
comments      target(type,id), body, author_id
audit_log     actor, via, tool, args, result, at          -- MCP 쓰기 전부 기록
embeddings    owner(type,id), chunk, vector                -- 검색용 (P2)
```

위키 기본 섹션 (현장): `개요 / 입지·접근성 / 시장지표 / 경쟁·공급 / 사례비교 / 인허가·규제 / 리스크 / 미결사항 / 타임라인`
위키 기본 섹션 (주제): `요약 / 수요 / 공급 / 가격 / 정책 / 사례 / 시사점`

## 6. "같은 글을 같이 쓰기" — 동시 작성 규칙

여러 사람의 Claude 가 동시에 같은 현장을 만질 때 충돌 · 덮어쓰기를 막는 장치.

1. **이어쓰기가 기본** — `append_wiki` 는 섹션 끝에 블록을 추가만 함. 충돌 없음. 블록마다 작성자 · 출처 표시.
2. **고쳐쓰기는 낙관적 잠금** — `revise_wiki_section(code, section, new_md, base_rev)`.
   base_rev 가 최신이 아니면 거절하고 **최신 본문을 돌려줌** → Claude 가 합쳐서 재시도.
3. **정리(컴파일)는 별도 행위** — 블록이 쌓여 지저분해지면 누군가 `revise` 로 섹션을 다시 써서 정리.
   이전 블록들은 리비전에 남음 (위키 히스토리처럼 diff 로 열람).
4. **글(Article)도 같은 규칙** — 섹션(`## 제목`) 단위 패치 + base_rev.
5. **발행은 사람만** — MCP 로는 `submit_for_review` 까지. 웹 /admin 에서 편집장이 발행.

## 7. MCP 도구 목록

모든 쓰기 도구는 `via`(클라이언트 이름)와 사용자 신원을 audit_log 에 남긴다.

**조회**
| 도구 | 설명 |
|---|---|
| `whoami` | 내 이름 · 권한 · 최근 내가 만진 코드 |
| `search(query, codes?, kind?, from?, to?)` | 자료 · 위키 · 글 통합 검색 (FTS → P2 에서 하이브리드 벡터) |
| `list_places(kind?, use_type?, region?)` | 현장 · 사례 목록 |
| `get_place(code)` | 위키 전문 + 최근 자료 + 지표 표 + 연결된 글 — "이 현장 지금 어디까지 됐어?" |
| `get_source(id)` / `get_article(slug)` | 개별 조회 |
| `compare(codes[], metrics[])` | 여러 현장/사례 지표 비교 표 |

**쓰기**
| 도구 | 설명 |
|---|---|
| `create_place(kind, name, address?)` | 코드 발급 + 주소 기반 토지정보 자동 첨부. 비슷한 이름/주소가 있으면 먼저 후보 반환 |
| `add_source(codes[], url? \| text? \| file?, title, summary, key_points[])` | 자료 등록. URL/해시로 중복 감지 → 기존 자료에 코드만 추가 |
| `add_facts(code, facts[{metric, value, unit, as_of, source_id}])` | 숫자 지표 등록 |
| `append_wiki(code, section, body_md, source_ids[])` | 위키 이어쓰기 |
| `revise_wiki_section(code, section, body_md, base_rev, reason)` | 위키 정리 · 고쳐쓰기 |
| `draft_article(type, title, codes[], body_md, source_ids[])` | 웹진 초안 |
| `patch_article(slug, section, body_md, base_rev)` | 초안 섹션 수정 |
| `submit_for_review(slug)` | 검토 요청 |
| `comment(target, body)` | 의견 남기기 (남의 글은 이걸로만) |

**프롬프트 (MCP prompts) — 모두가 같은 형식으로 쓰게 하는 장치**
- `/사례조사` — 개요 · 개발구조 · 시설구성 · MD/테넌트 · 성과지표 · 시사점 템플릿
- `/시장조사` — 범위 · 수요 · 공급 · 가격 · 전망 · 출처 템플릿
- `/현장답사` — 사진 · 동선 · 주변시설 · 인상 메모 템플릿
- `/자료넣기` — "이 링크/파일 요약해서 A26-001 에 넣어줘" 흐름 고정

**요약은 클라이언트(각자의 Claude)가 한다.** 서버는 LLM 을 부르지 않고 형식 검증 · 저장만 →
서버 API 비용 0, 구조 단순. (자동 태깅 · 임베딩만 P2 에서 서버 측 추가 검토)

## 8. 사용 흐름 예시

```
팀원A (Claude 웹):  "이 기사 A26-001 에 넣어줘 — https://…"
  → Claude: add_source(codes=[A26-001], url, summary, key_points)
  → Claude: add_facts(A26-001, [{metric:"오피스 임대료", value:9.8, unit:"만원/3.3㎡", as_of:"2026-10"}])
  → Claude: append_wiki(A26-001, "시장지표", "- 성수 오피스 평균 임대료 9.8만원 (S-000231)")

팀원B (Claude Code): "A26-001 이랑 C26-014 비교해서 사례조사 초안 써줘"
  → get_place × 2, compare(...) → draft_article(type=case, …) → submit_for_review

편집장 (웹 /admin):  초안 검토 → 수정 → 발행 → 웹진 첫 화면 + 주간 다이제스트 메일
```

## 9. 웹진 화면 (Vercel)

| 경로 | 내용 |
|---|---|
| `/` | 커버스토리, 최신 시장조사 · 사례조사, 이번 주 업데이트된 현장, 현장 지도 |
| `/articles/[slug]` | 매거진형 본문 · 각주식 출처 · 연결된 현장 카드 |
| `/p/[code]` | 현장/사례 위키 — 탭: 개요(위키) · 자료 · 지표(표/차트) · 글 · 변경이력 |
| `/t/[slug]` | 주제 허브 |
| `/sources` | 자료 라이브러리 (필터: 코드 · 종류 · 기간 · 작성자) |
| `/search` | 통합 검색 |
| `/admin` | 검토 큐, 발행, 사용자 · 토큰 관리 |
| `/connect` | **커넥터 연결 안내** — Claude 웹/데스크톱/Code 별 1분 가이드 |

- 사내 전용: 로그인 필수, 회사 도메인 계정만.
- 렌더링: 글 · 위키는 ISR + 쓰기 시 `revalidatePath`.

## 10. 인증 · 커넥터 연결

- **Claude 웹/데스크톱**: 커스텀 커넥터(원격 MCP) — OAuth 로 로그인. Team/Enterprise 플랜이면 조직 관리자가
  커넥터 URL 을 한 번 등록하고, 팀원은 각자 "연결"만 누르면 됨.
- **Claude Code**: `claude mcp add --transport http mixlab https://<도메인>/api/mcp` (OAuth 또는 개인 토큰 헤더).
- **REST**: 개인 API 토큰 (웹 /admin 에서 발급 · 폐기).
- OAuth 제공자: Supabase Auth (Google Workspace 또는 MS365 SSO) — 회사 도메인 제한.
- 권한: `viewer`(읽기) / `contributor`(자료 · 위키 · 초안) / `editor`(발행 · 정리 · 삭제).

## 11. 보안 · 저작권 메모

- 유료 리포트 · 사내 기밀 자료: `visibility=restricted` 로 원문 파일은 Storage 비공개 버킷 + 서명 URL, 검색 결과엔 요약만.
- 외부 기사는 전문 저장 대신 **링크 + 요약 + 핵심 수치**만 저장 (저작권).
- 삭제는 soft delete. MCP 쓰기는 전부 audit_log.
- MCP 도구 응답에 들어가는 자료 본문은 "데이터"로 표시 — 자료 안의 문장을 지시로 따르지 않도록 도구 설명에 명시.

## 12. 단계별 범위

| 단계 | 기간(안) | 범위 |
|---|---|---|
| **P0 — 쌓이는지 확인** | 1~2주 | Supabase 스키마, MCP 도구 6개(whoami · search · get_place · create_place · add_source · append_wiki), 로그인, 현장 위키 읽기 화면, `/connect` 안내 |
| **P1 — 웹진** | +2주 | 글 초안 · 검토 · 발행, 웹진 디자인, add_facts · compare · 지표 차트, MCP 프롬프트 템플릿, revise + 리비전 diff |
| **P2 — 똑똑하게** | +2~3주 | 벡터 검색, 토지정보 자동 첨부, 현장 지도, REST API + OpenAPI 문서, 주간 다이제스트 메일, 자동 태깅 |

## 13. 결정이 필요한 것

1. 팀원들의 Claude 플랜 (Team/Enterprise 면 커넥터 일괄 배포 가능) · 다른 AI 클라이언트도 붙일지
2. 로그인 계정 체계 — Google Workspace / MS365 / 이메일 매직링크
3. 웹진을 완전 사내용으로 둘지, 일부 글을 외부 공개할지
4. 코드 형식 확정 (`A26-001` / `C26-001` / `T-slug` 안)
5. 편집장(발행 권한자) 지정 여부
6. 서버 측 AI 처리(자동 요약 · 태깅) 허용 여부 — 허용 시 API 비용 발생
