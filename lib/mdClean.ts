// 편집기(MDXEditor)가 내보내는 마크다운을 팀 원래 모양으로 되돌린다.
// 내용은 그대로, 쓸데없는 이스케이프 · 표 칸 맞춤 공백 · 글머리표 기호만 정리 → 수정 이력 비교에서 잡음이 안 생기게.
export function cleanMarkdown(md: string): string {
  const lines = md.replace(/\r\n/g, "\n").split("\n");
  let inFence = false;
  const out = lines.map((line) => {
    if (/^\s*(```|~~~)/.test(line)) {
      inFence = !inFence;
      return line;
    }
    if (inFence) return line;
    let l = line
      // 위키 문법: [[문서]] · [[문서|글자]] · [[분류:…]] · [* 각주]
      .replace(/\\?\[\\\[([^\n]*?)\\?\]\\?\]/g, (_m, inner: string) => `[[${inner.replace(/\\([|_*\[\]])/g, "$1")}]]`)
      .replace(/\\\[\\\*\s?([^\n]*?)\\?\]/g, (_m, inner: string) => `[* ${inner.replace(/\\([_*\[\]])/g, "$1")}]`)
      .replace(/\\\[(S-\d{6})\\?\]/g, "[$1]") // 근거 인용
      .replace(/\\\[([^\]\n]*?)\\?\](?![(\[:])/g, "[$1]") // [테스트] 같은 대괄호 글자 (링크가 아닐 때)
      .replace(/\\([=&])/g, "$1") // = & 는 이스케이프 불필요
      .replace(/(^|\s)\\~(?=\s|$)/g, "$1~") // 띄어 쓴 물결(6층 ~ 49층)은 취소선이 안 되므로 그대로
      .replace(/&#x20;/g, " ");
    // 글머리표 * → -
    l = l.replace(/^(\s*)\* (?=\S)/, "$1- ");
    // 표: 칸 맞춤 공백 제거, 구분선은 ---
    if (/^\s*\|.*\|\s*$/.test(l)) {
      const cells = l.trim().slice(1, -1).split(/(?<!\\)\|/).map((c) => c.trim());
      const sep = cells.every((c) => /^:?-{3,}:?$/.test(c));
      l = sep ? "|" + cells.map((c) => c.replace(/-+/, "---")).join("|") + "|" : "| " + cells.join(" | ") + " |";
    }
    return l;
  });
  return out.join("\n").replace(/\n{3,}/g, "\n\n").trimEnd() + "\n";
}
