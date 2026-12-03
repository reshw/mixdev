"use client";
// 글 편집 화면 — 블로그 · 위키식 편집기(보이는 그대로) + 제목 · 부제 · 표지. 저장은 마크다운.
import dynamic from "next/dynamic";
import { useActionState, useState } from "react";
import { uploadImage } from "@/lib/upload";

const RichEditor = dynamic(() => import("@/components/RichEditor"), {
  ssr: false,
  loading: () => <div className="rich-loading">편집기를 불러오는 중…</div>,
});

type Init = { id: number; rev: number; title: string; dek: string; cover_url: string; body_md: string; isEditor: boolean; status: string };
type State = { error?: string };

export function Editor({ init, action }: { init: Init; action: (s: State, fd: FormData) => Promise<State> }) {
  const [state, run, pending] = useActionState(action, {});
  const [body, setBody] = useState(init.body_md);
  const [cover, setCover] = useState(init.cover_url);
  const [coverBusy, setCoverBusy] = useState(false);
  const dirty = body.trim() !== init.body_md.trim();

  async function pickCover(f: File | undefined) {
    if (!f) return;
    setCoverBusy(true);
    try {
      setCover(await uploadImage(f));
    } catch {
      /* uploadImage 가 알림을 띄운다 */
    } finally {
      setCoverBusy(false);
    }
  }

  return (
    <form action={run} className="ed">
      <input type="hidden" name="id" value={init.id} />
      <input type="hidden" name="base_rev" value={init.rev} />
      <input type="hidden" name="body_md" value={body} />
      <input type="hidden" name="cover_url" value={cover} />

      <input name="title" defaultValue={init.title} required className="ed-title" placeholder="제목" aria-label="제목" />
      <input name="dek" defaultValue={init.dek} className="ed-dek" placeholder="부제 — 한두 문장 요약" aria-label="부제" />

      <div className="ed-cover">
        {cover ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={cover} alt="표지" />
        ) : (
          <span className="muted">표지 이미지 없음</span>
        )}
        <label className="btn-ghost">
          {coverBusy ? "올리는 중…" : cover ? "표지 바꾸기" : "표지 올리기"}
          <input type="file" accept="image/*" hidden onChange={(e) => pickCover(e.target.files?.[0])} />
        </label>
        {cover && (
          <button type="button" className="secondary" onClick={() => setCover("")}>
            표지 빼기
          </button>
        )}
      </div>

      <RichEditor markdown={init.body_md} diffMarkdown={init.body_md} onChange={setBody} />
      <p className="ed-tip">
        소제목은 <b>문단 형식</b>에서, 이미지는 <b>이미지 넣기</b>나 붙여넣기로. 근거 자료는 본문에 <code>[S-000012]</code> 처럼 적으면 사례집에서 각주가 됩니다. 오른쪽 위 전환 버튼으로 마크다운 원문 · 바뀐 곳을 볼 수 있습니다.
      </p>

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
