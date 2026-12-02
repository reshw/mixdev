import { Marked } from "marked";

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

// 팀원 · AI 가 쓴 마크다운을 안전하게 렌더: 원시 HTML 은 글자로, 링크는 http(s)/mailto 만.
const md = new Marked({ gfm: true, breaks: true });
md.use({
  renderer: {
    html(token) {
      return esc(token.text);
    },
    link(token) {
      const href = /^(https?:|mailto:|\/|#)/i.test(token.href) ? token.href : "#";
      const inner = this.parser.parseInline(token.tokens);
      return `<a href="${esc(href)}" target="_blank" rel="noopener noreferrer">${inner}</a>`;
    },
    image(token) {
      return /^https?:/i.test(token.href) ? `<img src="${esc(token.href)}" alt="${esc(token.text)}" loading="lazy">` : esc(token.text);
    },
  },
});

export function renderMd(src: string): string {
  return md.parse(src, { async: false }) as string;
}
