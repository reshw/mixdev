import { renderMd } from "@/lib/md";
import { SOURCE_CITE_RE, type Source } from "@/lib/core";

/** 본문의 [S-000012] 인용을 [1] 각주로 바꾸고, 아래에 출처 목록을 붙인다. */
export function ArticleBody({ body, sources, showCodes = false }: { body: string; sources: Source[]; showCodes?: boolean }) {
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

  return (
    <>
      <div className="prose article-prose" dangerouslySetInnerHTML={{ __html: renderMd(replaced) }} />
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
}
