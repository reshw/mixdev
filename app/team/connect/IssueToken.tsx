"use client";

import { useActionState } from "react";

type State = { url?: string; error?: string };

export function IssueToken({ action, hasMember }: { action: (s: State) => Promise<State>; hasMember: boolean }) {
  const [state, run, pending] = useActionState(action, {});
  if (!hasMember) {
    return <p className="muted">회사 메일로 로그인하면 여기서 내 커넥터 주소를 직접 발급할 수 있습니다.</p>;
  }
  return (
    <div style={{ display: "grid", gap: 10 }}>
      {state.url ? (
        <>
          <p>
            새 커넥터 주소입니다. <b>이 화면을 벗어나면 다시 볼 수 없으니</b> 지금 복사해 등록하세요. 예전 주소는 더 이상 쓸 수 없습니다.
          </p>
          <pre style={{ whiteSpace: "pre-wrap", wordBreak: "break-all" }}>{state.url}</pre>
          <button type="button" className="secondary" onClick={() => navigator.clipboard.writeText(state.url!)}>
            복사
          </button>
        </>
      ) : (
        <form action={run}>
          <p className="muted">발급하면 예전에 받은 주소는 바로 못 쓰게 됩니다. 이미 연결해 둔 Claude 가 있으면 새 주소로 바꿔 등록하세요.</p>
          <button type="submit" disabled={pending}>
            {pending ? "발급 중…" : "내 커넥터 주소 발급"}
          </button>
        </form>
      )}
      {state.error && <div className="error">{state.error}</div>}
    </div>
  );
}
