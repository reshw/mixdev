"use client";
// 웹 편집기 (1단계): 마크다운 + 실시간 미리보기. 다음 단계에서 블로그식(WYSIWYG · 이미지) 편집기로 바꾼다.
import { useActionState, useMemo, useState } from "react";
import { renderMd } from "@/lib/md";

type Init = { id: number; rev: number; title: string; dek: string; cover_url: string; body_md: string; isEditor: boolean; status: string };
type State = { error?: string };

export function Editor({ init, action }: { init: Init; action: (s: State, fd: FormData) => Promise<State> }) {
  const [state, run, pending] = useActionState(action, {});
  const [body, setBody] = useState(init.body_md);
  const [tab, setTab] = useState<"write" | "preview">("write");
  const html = useMemo(() => renderMd(body.replace(/\[(S-\d{6})\]/g, "<sup>[$1]</sup>")), [body]);
  const dirty = body !== init.body_md;

  return (
    <form action={run} className="ed">
      <input type="hidden" name="id" value={init.id} />
      <input type="hidden" name="base_rev" value={init.rev} />

      <div className="ed-meta">
        <label>
          <span>제목</span>
          <input name="title" defaultValue={init.title} required />
        </label>
        <label>
          <span>부제</span>
          <input name="dek" defaultValue={init.dek} placeholder="한두 문장 요약" />
        </label>
        <label>
          <span>표지 이미지 주소</span>
          <input name="cover_url" defaultValue={init.cover_url} placeholder="https://…" inputMode="url" />
        </label>
      </div>

      <div className="ed-tabs" role="tablist">
        <button type="button" role="tab" aria-selected={tab === "write"} className={tab === "write" ? "on" : ""} onClick={() => setTab("write")}>
          쓰기
        </button>
        <button type="button" role="tab" aria-selected={tab === "preview"} className={tab === "preview" ? "on" : ""} onClick={() => setTab("preview")}>
          미리보기
        </button>
        <span className="ed-hint">## 소제목 · **굵게** · - 목록 · | 표 | · 근거는 [S-000012]</span>
      </div>

      <div className={`ed-panes show-${tab}`}>
        <textarea name="body_md" value={body} onChange={(e) => setBody(e.target.value)} spellCheck={false} aria-label="본문 (마크다운)" />
        <div className="ed-preview prose article-prose" dangerouslySetInnerHTML={{ __html: html }} />
      </div>

      <div className="ed-foot">
        <label className="ed-note">
          <span>{init.isEditor && init.status !== "draft" ? "에디터 수정 메모 (작성자에게 보임)" : "무엇을 고쳤는지 한 줄"}</span>
          <input name="note" placeholder="예: 앵커테넌트 표 분모 명시, 오타 수정" />
        </label>
        {state.error && (
          <div className="error" role="alert" style={{ whiteSpace: "pre-wrap" }}>
            {state.error}
          </div>
        )}
        <div className="ed-btns">
          <a href={`/team/articles/${init.id}`} className="btn-ghost">
            취소
          </a>
          <button type="submit" disabled={pending}>
            {pending ? "저장 중…" : dirty ? "저장" : "저장 (본문 변경 없음)"}
          </button>
        </div>
      </div>
    </form>
  );
}
