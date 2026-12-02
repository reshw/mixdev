import { renderMd, withToc, type TocItem } from "@/lib/md";
import { SOURCE_CITE_RE, type Source } from "@/lib/core";

/** 본문의 [S-000012] 인용을 [1] 각주로 바꾸고, 아래에 출처 목록을 붙인다. */
export function ArticleBody({ body, sources, showCodes = false, toc: showToc = false }: { body: string; sources: Source[]; showCodes?: boolean; toc?: boolean }) {
  const byCode = new Map(sources.map((s) => [s.code, s]));
  const order: string[] = [];
  const replaced = body.replace(SOURCE_CITE_RE, (_, code: string) => {
    if (!byCode.has(code)) return "";
    let n = order.indexOf(code) + 1;
    if (!n) n = order.push(code);
    return `[[${n}]](#fn-${n})`;
  });
  // 본문에 인용되지 않은 참고 자료도 뒤에 붙인다
  for (const s of sources) if (!order.includes(s.code)) order.push(s.code);

  const { html, toc } = withToc(renderMd(replaced));
  const hasToc = showToc && toc.length >= 3;

  const content = (
    <>
      {hasToc && (
        <details className="toc-inline">
          <summary>목차</summary>
          <TocList toc={toc} />
        </details>
      )}
      <div className="prose article-prose" dangerouslySetInnerHTML={{ __html: html }} />
      {order.length > 0 && (
        <section className="footnotes">
          <h2>출처</h2>
          <ol>
            {order.map((code, i) => {
              const s = byCode.get(code)!;
              const link = s.url && /^https?:/i.test(s.url) && s.visibility !== "restricted";
              return (
                <li key={code} id={`fn-${i + 1}`}>
                  {link ? (
                    <a href={s.url!} target="_blank" rel="noopener noreferrer">
                      {s.title}
                    </a>
                  ) : (
                    s.title
                  )}
                  {s.published_at && <span className="muted"> · {s.published_at}</span>}
                  {showCodes && <span className="code muted"> · {s.code}</span>}
                </li>
              );
            })}
          </ol>
        </section>
      )}
    </>
  );

  if (!hasToc) return content;
  return (
    <div className="doc">
      <div className="doc-main">{content}</div>
      <aside className="toc-side" aria-label="목차">
        <div className="toc-title">목차</div>
        <TocList toc={toc} />
      </aside>
    </div>
  );
}

function TocList({ toc }: { toc: TocItem[] }) {
  let n2 = 0;
  let n3 = 0;
  return (
    <ol className="toc-list">
      {toc.map((t) => {
        if (t.level === 2) {
          n2++;
          n3 = 0;
        } else n3++;
        return (
          <li key={t.id} className={t.level === 3 ? "l3" : undefined}>
            <a href={`#${t.id}`}>
              <span className="n">{t.level === 2 ? `${n2}.` : `${n2}.${n3}`}</span> {t.text}
            </a>
          </li>
        );
      })}
    </ol>
  );
}
