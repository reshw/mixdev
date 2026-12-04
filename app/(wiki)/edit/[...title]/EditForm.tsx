"use client";
// 문서 편집 — 전체 또는 한 문단. 보이는 그대로 편집하고 저장은 마크다운(+ 위키 문법).
import dynamic from "next/dynamic";
import { useActionState, useState } from "react";

const RichEditor = dynamic(() => import("@/components/RichEditor"), {
  ssr: false,
  loading: () => <div className="rich-loading">편집기를 불러오는 중…</div>,
});

type State = { error?: string };

export function EditForm({
  title,
  baseRev,
  section,
  initial,
  isNew,
  templates,
  template,
  cancelHref,
  action,
}: {
  title: string;
  baseRev: number;
  section: number | null;
  initial: string;
  isNew: boolean;
  templates: string[];
  template: string | null;
  cancelHref: string;
  action: (s: State, fd: FormData) => Promise<State>;
}) {
  const [state, run, pending] = useActionState(action, {});
  const [body, setBody] = useState(initial);
  const dirty = body.trim() !== initial.trim() || isNew;

  return (
    <form action={run} className="ed">
      <input type="hidden" name="title" value={title} />
      <input type="hidden" name="base_rev" value={baseRev} />
      {section != null && <input type="hidden" name="section" value={section} />}
      <input type="hidden" name="body_md" value={body} />

      {isNew && (
        <div className="wk-newbar">
          <span className="muted">틀에서 시작:</span>
          {templates.map((t) => (
            <a key={t} href={`?template=${encodeURIComponent(t)}`} className={t === template ? "on" : ""}>
              {t.replace(/^틀:/, "")}
            </a>
          ))}
          <a href="?" className={!template ? "on" : ""}>
            빈 문서
          </a>
          <label className="wk-kind">
            <span className="muted">코드 발급</span>
            <select name="kind" defaultValue={template === "틀:사례조사" ? "case" : template === "틀:분석현장" ? "analysis" : template === "틀:시장조사" ? "topic" : ""}>
              <option value="">없음</option>
              <option value="case">사례 (C26-…)</option>
              <option value="analysis">분석현장 (A26-…)</option>
              <option value="topic">주제 (T26-…)</option>
            </select>
          </label>
        </div>
      )}

      <RichEditor markdown={initial} diffMarkdown={initial} onChange={setBody} />
      <p className="ed-tip">
        문서 링크 <code>[[문서명]]</code> · 분류 <code>[[분류:지식산업센터]]</code> · 자료 각주 <code>[S-000012]</code> · 각주 <code>[* 설명]</code>. 소제목(##)이 곧 목차가 됩니다 — 틀의 목차는 출발점일 뿐이니 문서에 맞게 바꾸세요. 오른쪽 위 전환 버튼으로 마크다운 원문을 직접 고칠 수 있습니다.
      </p>

      <div className="ed-foot">
        <label className="ed-note">
          <span>편집 요약 — 무엇을 고쳤는지 한 줄 (역사에 남습니다)</span>
          <input name="summary" placeholder="예: 층별 현황 표 추가, 오타 수정" maxLength={200} />
        </label>
        {state.error && (
          <div className="error" role="alert" style={{ whiteSpace: "pre-wrap" }}>
            {state.error}
          </div>
        )}
        <div className="ed-btns">
          <a href={cancelHref} className="btn-ghost">
            취소
          </a>
          <button type="submit" disabled={pending || !dirty}>
            {pending ? "저장 중…" : isNew ? "문서 만들기" : dirty ? "저장" : "바뀐 내용 없음"}
          </button>
        </div>
      </div>
    </form>
  );
}
