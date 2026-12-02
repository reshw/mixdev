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
      // 각주(#fn-1) · 목차(#s-1) · 사이트 안 링크는 같은 탭에서. 새 탭은 외부 링크만.
      if (/^[#/]/.test(href)) return `<a href="${esc(href)}">${inner}</a>`;
      return `<a href="${esc(href)}" target="_blank" rel="noopener noreferrer">${inner}</a>`;
    },
    image(token) {
      // 외부 https 이미지 + 사이트에 올린 이미지(/media/… — 로그인한 사람만 열림)
      return /^(https?:|\/media\/)/i.test(token.href) ? `<img src="${esc(token.href)}" alt="${esc(token.text)}" loading="lazy">` : esc(token.text);
    },
  },
});

export function renderMd(src: string): string {
  const html = md.parse(src, { async: false }) as string;
  // 넓은 표는 감싸서 가로 스크롤 (모바일에서 화면 밖으로 넘치지 않게)
  return html.replace(/<table>/g, '<div class="tbl"><table>').replace(/<\/table>/g, "</table></div>");
}

export type TocItem = { id: string; level: 2 | 3; text: string };

/** 렌더된 본문의 h2 · h3 에 id 를 달고 목차를 뽑는다. */
export function withToc(html: string): { html: string; toc: TocItem[] } {
  const toc: TocItem[] = [];
  const HEADING = new RegExp("<h([23])>([\\s\\S]*?)</h\\1>", "g");
  const out = html.replace(HEADING, (_, lv: string, inner: string) => {
    const id = `s-${toc.length + 1}`;
    toc.push({ id, level: Number(lv) as 2 | 3, text: inner.replace(/<[^>]+>/g, "").replace(/&amp;/g, "&").replace(/&#39;/g, "'").replace(/&quot;/g, '"').trim() });
    return `<h${lv} id="${id}">${inner}</h${lv}>`;
  });
  return { html: out, toc };
}
