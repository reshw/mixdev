import Link from "next/link";
import { redirect } from "next/navigation";
import { requireMember } from "@/lib/teamSession";
import { findDoc, searchWiki } from "@/lib/wiki";
import { docPath } from "@/lib/wikiText";

export const dynamic = "force-dynamic";
export const metadata = { title: "검색" };

/** 나무위키처럼: 같은 제목 · 코드 · 별칭이 있으면 그 문서로 바로, 없으면 결과 + 새 문서 만들기 */
export default async function SearchPage({ searchParams }: { searchParams: Promise<{ q?: string; all?: string }> }) {
  const me = await requireMember();
  const { q = "", all } = await searchParams;
  const query = q.trim();
  if (query && !all) {
    if (/^S-\d{6}$/i.test(query)) redirect(docPath(`자료:${query.toUpperCase()}`));
    const hit = await findDoc(query);
    if (hit) redirect(docPath(hit.doc.title));
  }
  const { docs, sources } = query ? await searchWiki(query) : { docs: [], sources: [] };

  return (
    <article className="wk-doc">
      <header className="wk-head">
        <h1>&lsquo;{query}&rsquo; 검색</h1>
      </header>
      <form action="/search" className="wk-bigsearch">
        <input name="q" defaultValue={query} placeholder="문서 제목 · 코드(C26-001) · 내용" autoFocus />
        <input type="hidden" name="all" value="1" />
        <button type="submit">검색</button>
      </form>
      {query && me.role !== "viewer" && (
        <p className="wk-missing">
          <b>{query}</b> 문서가 없습니다. <Link href={docPath(query, "/edit")}>새로 만들기</Link>
        </p>
      )}
      <h2 className="wk-h2">문서 ({docs.length})</h2>
      {docs.length ? (
        <ul className="wk-results">
          {docs.map((d) => (
            <li key={d.title}>
              <Link href={docPath(d.title)}>{d.title}</Link>
              <p>{d.snippet}</p>
            </li>
          ))}
        </ul>
      ) : (
        <p className="muted">없음</p>
      )}
      <h2 className="wk-h2">자료 ({sources.length})</h2>
      {sources.length ? (
        <ul className="wk-results">
          {sources.map((s) => (
            <li key={s.code}>
              <Link href={docPath(`자료:${s.code}`)}>
                <span className="code">{s.code}</span> {s.title}
              </Link>
              <p>{s.summary.slice(0, 180)}</p>
            </li>
          ))}
        </ul>
      ) : (
        <p className="muted">없음</p>
      )}
    </article>
  );
}
