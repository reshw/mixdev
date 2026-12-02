import { reissueToken } from "@/lib/emailLogin";
import { currentMember } from "@/lib/teamSession";
import { IssueToken } from "./IssueToken";

const SITE = process.env.PUBLIC_SITE_URL ?? "https://mixdev.vercel.app";

async function issue(): Promise<{ url?: string; error?: string }> {
  "use server";
  const m = await currentMember();
  if (!m) return { error: "회사 메일로 로그인한 뒤 발급할 수 있습니다." };
  try {
    return { url: `${SITE}/api/mcp/${await reissueToken(m.id)}` };
  } catch (e) {
    console.error(e);
    return { error: "발급하지 못했습니다. 다시 시도하세요." };
  }
}

export default async function ConnectPage() {
  const me = await currentMember();
  const url = `${SITE}/api/mcp/<개인토큰>`;
  return (
    <div style={{ maxWidth: 760, marginBottom: 64 }}>
      <div className="eyebrow" style={{ marginTop: 32 }}>1분 설정</div>
      <h1>내 Claude 에 MIX Lab 연결하기</h1>
      <p>
        아래에서 발급한 <b>개인 커넥터 주소</b>(<span className="code">{url}</span>)를 한 번만 등록하면, 대화 중에
        “이 기사 A26-001 에 넣어줘”, “C26-003 위키 요약해줘” 처럼 말하는 것만으로 자료가 쌓입니다.
        주소에 개인 토큰이 들어 있으니 다른 사람과 공유하지 마세요.
      </p>

      <div className="panel">
        <h2 style={{ marginTop: 0 }}>내 커넥터 주소</h2>
        <IssueToken action={issue} hasMember={!!me} />
      </div>

      <div className="panel">
        <h2 style={{ marginTop: 0 }}>Claude 웹 · 데스크톱 앱</h2>
        <ol>
          <li>설정 → <b>커넥터</b> → <b>커스텀 커넥터 추가</b></li>
          <li>이름: <span className="code">MIX Lab</span>, URL: 받은 개인 커넥터 주소 붙여넣기</li>
          <li>새 대화에서 도구 메뉴에 MIX Lab 이 켜져 있는지 확인</li>
        </ol>
      </div>

      <div className="panel">
        <h2 style={{ marginTop: 0 }}>Claude Code</h2>
        <pre>{`claude mcp add --transport http --scope user mixlab ${SITE}/api/mcp --header "Authorization: Bearer <개인토큰>"`}</pre>
      </div>

      <div className="panel">
        <h2 style={{ marginTop: 0 }}>처음 써볼 말</h2>
        <ul>
          <li>“MIX Lab 에서 내 정보 확인해줘”</li>
          <li>“성수동 ○○ 부지를 분석현장으로 만들어줘. 주소는 …”</li>
          <li>“이 기사 읽고 A26-001 에 자료로 넣고, 시장지표 섹션에 핵심 수치 정리해줘 — https://…”</li>
          <li>“A26-001 위키 지금 어디까지 됐어? 비어 있는 섹션 알려줘”</li>
        </ul>
      </div>

      <h2>코드 규칙</h2>
      <table className="prose">
        <tbody>
          <tr><td className="code">A26-001</td><td>분석현장 — 우리가 검토하는 대상지</td></tr>
          <tr><td className="code">C26-001</td><td>사례 — 비교 · 참고용 벤치마크</td></tr>
          <tr><td className="code">T26-001</td><td>주제 — 특정 현장에 안 묶이는 시장조사</td></tr>
          <tr><td className="code">S-000001</td><td>자료 — 기사 · 보고서 · 메모 하나</td></tr>
        </tbody>
      </table>
    </div>
  );
}
