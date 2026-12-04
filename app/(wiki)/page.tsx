import Link from "next/link";
import { requireMember } from "@/lib/teamSession";
import { allCategories, categoryMembers, getDocByTitle, listDocs, memberNames, recentChanges, renderWiki, viaLabel } from "@/lib/wiki";
import { docPath, kst, namespaceOf } from "@/lib/wikiText";

export const dynamic = "force-dynamic";
export const metadata = { title: "대문" };

export default async function FrontPage() {
  const me = await requireMember();
  const [front, cats, docs, changes] = await Promise.all([getDocByTitle("대문"), allCategories(), listDocs(300), recentChanges(12)]);
  const [rendered, names, groups] = await Promise.all([
    front ? renderWiki(front.body_md, { title: "대문", editable: me.role !== "viewer" }) : null,
    memberNames(changes.map((c) => c.editor_id)),
    Promise.all(cats.slice(0, 8).map(async (c) => ({ ...c, members: await categoryMembers(c.name) }))),
  ]);
  const articles = docs.filter((d) => !namespaceOf(d.title) && d.title !== "대문");

  return (
    <div className="wk-front">
      <section className="wk-front-main">
        <header className="wk-head">
          <h1>MIX Lab 복합개발 위키</h1>
          {me.role !== "viewer" && (
            <div className="wk-tabs">
              <Link href={docPath("대문", "/edit")}>대문 편집</Link>
            </div>
          )}
        </header>
        <form action="/search" className="wk-bigsearch">
          <input name="q" placeholder="문서 제목 · 코드(C26-001) · 내용으로 찾기" />
          <button type="submit">찾기</button>
        </form>
        {rendered ? (
          <div className="prose wk-body" dangerouslySetInnerHTML={{ __html: rendered.html }} />
        ) : (
          <p className="wk-meta">
            복합사업팀이 사례조사 · 시장조사 · 분석현장을 함께 쌓는 위키입니다. 누구나 문서를 만들고 고칠 수 있고, 모든 판이 역사에 남습니다. 팀원이 시킨 Claude 도 MCP 로 같은 문서를 읽고 고칩니다.
          </p>
        )}

        {groups.map((g) => (
          <section key={g.name} className="wk-group">
            <h2 className="wk-h2">
              <Link href={docPath(`분류:${g.name}`)}>{g.name}</Link> <span className="muted">({g.count})</span>
            </h2>
            <ul className="wk-catlist">
              {g.members.map((t) => (
                <li key={t}>
                  <Link href={docPath(t)}>{t}</Link>
                </li>
              ))}
            </ul>
          </section>
        ))}

        <section className="wk-group">
          <h2 className="wk-h2">모든 문서 ({articles.length})</h2>
          <ul className="wk-catlist">
            {articles.map((d) => (
              <li key={d.title}>
                <Link href={docPath(d.title)}>{d.title}</Link>
                {d.code && <span className="code muted"> {d.code}</span>}
              </li>
            ))}
          </ul>
        </section>
      </section>

      <aside className="wk-front-side">
        <div className="wk-box">
          <div className="wk-box-h">
            최근 변경 <Link href="/recent">더 보기</Link>
          </div>
          <ul className="wk-mini">
            {changes.map((c, i) => {
              const via = viaLabel(c.via);
              return (
                <li key={i}>
                  <Link href={c.rev > 1 ? `${docPath(c.title, "/diff")}?rev=${c.rev}` : docPath(c.title)}>{c.title}</Link>
                  <span className="muted">
                    {" "}
                    {kst(c.created_at).slice(5)} · {names.get(c.editor_id ?? "") ?? "?"}
                    {via ? ` (${via})` : ""}
                  </span>
                </li>
              );
            })}
          </ul>
        </div>
        <div className="wk-box">
          <div className="wk-box-h">틀</div>
          <ul className="wk-mini">
            {docs
              .filter((d) => namespaceOf(d.title) === "틀")
              .map((d) => (
                <li key={d.title}>
                  <Link href={docPath(d.title)}>{d.title}</Link>
                </li>
              ))}
          </ul>
        </div>
        <div className="wk-box">
          <div className="wk-box-h">도움말</div>
          <ul className="wk-mini">
            {docs
              .filter((d) => namespaceOf(d.title) === "도움말")
              .map((d) => (
                <li key={d.title}>
                  <Link href={docPath(d.title)}>{d.title}</Link>
                </li>
              ))}
          </ul>
        </div>
      </aside>
    </div>
  );
}
