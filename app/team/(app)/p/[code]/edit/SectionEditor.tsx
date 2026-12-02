"use client";
// 위키 섹션 편집 — 이어쓰기(새 블록 덧붙임) 또는 고쳐쓰기(섹션 전체를 새 본문으로). 같은 블로그 · 위키식 편집기.
import dynamic from "next/dynamic";
import { useActionState, useState } from "react";

const RichEditor = dynamic(() => import("@/components/RichEditor"), {
  ssr: false,
  loading: () => <div className="rich-loading">편집기를 불러오는 중…</div>,
});

type State = { error?: string };

export function SectionEditor({
  code,
  section,
  mode,
  baseRev,
  initial,
  action,
}: {
  code: string;
  section: string;
  mode: "append" | "replace";
  baseRev: number;
  initial: string;
  action: (s: State, fd: FormData) => Promise<State>;
}) {
  const [state, run, pending] = useActionState(action, {});
  const [body, setBody] = useState(initial);
  const empty = !body.trim();

  return (
    <form action={run} className="ed">
      <input type="hidden" name="code" value={code} />
      <input type="hidden" name="section" value={section} />
      <input type="hidden" name="mode" value={mode} />
      <input type="hidden" name="base_rev" value={baseRev} />
      <input type="hidden" name="body_md" value={body} />

      <RichEditor markdown={initial} diffMarkdown={initial} onChange={setBody} />
      <p className="ed-tip">
        {mode === "append" ? "섹션 끝에 새 블록으로 덧붙습니다. 남이 쓴 블록은 그대로 남습니다." : "섹션 전체가 이 본문으로 바뀝니다. 이전 블록은 지우지 않고 '이전 기록' 으로 남습니다."} 근거 자료는{" "}
        <code>S-000012</code> 처럼 본문에 적으면 출처로 연결됩니다.
      </p>

      <div className="ed-foot">
        {state.error && (
          <div className="error" role="alert" style={{ whiteSpace: "pre-wrap" }}>
            {state.error}
          </div>
        )}
        <div className="ed-btns">
          <a href={`/team/p/${code}#${encodeURIComponent(section)}`} className="btn-ghost">
            취소
          </a>
          <button type="submit" disabled={pending || empty}>
            {pending ? "저장 중…" : mode === "append" ? "덧붙이기" : "고쳐쓰기 저장"}
          </button>
        </div>
      </div>
    </form>
  );
}
