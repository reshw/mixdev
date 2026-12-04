import Link from "next/link";
import { memberNames, recentChanges, viaLabel } from "@/lib/wiki";
import { docPath, kst } from "@/lib/wikiText";

export const dynamic = "force-dynamic";
export const metadata = { title: "최근 변경" };

export default async function RecentPage() {
  const changes = await recentChanges(150);
  const names = await memberNames(changes.map((c) => c.editor_id));
  let day = "";
  return (
    <article className="wk-doc">
      <header className="wk-head">
        <h1>최근 변경</h1>
      </header>
      <p className="wk-meta">모든 문서의 판이 최신순으로. &lsquo;Claude&rsquo; 표시는 그 사람이 시켜 Claude 가 MCP 로 고친 것.</p>
      {changes.length === 0 && <p className="muted">아직 변경이 없습니다.</p>}
      <ul className="wk-hist">
        {changes.map((c, i) => {
          const d = kst(c.created_at).slice(0, 10);
          const showDay = d !== day;
          day = d;
          const via = viaLabel(c.via);
          return (
            <li key={i} className={showDay ? "day-start" : ""}>
              {showDay && <div className="wk-day">{d}</div>}
              <span className="t">{kst(c.created_at).slice(11, 16)}</span>
              <Link href={docPath(c.title)} className="doc">
                {c.title}
              </Link>
              <span className="acts">
                (
                {c.rev > 1 ? <Link href={`${docPath(c.title, "/diff")}?rev=${c.rev}`}>비교</Link> : <span className="new">새 문서</span>}
                {" | "}
                <Link href={docPath(c.title, "/history")}>역사</Link>)
              </span>
              <b className="r">r{c.rev}</b>
              <span className={c.delta >= 0 ? "d plus" : "d minus"}>
                ({c.delta >= 0 ? "+" : ""}
                {c.delta})
              </span>
              <span className="who">
                {names.get(c.editor_id ?? "") ?? "?"}
                {via && <span className="via"> · {via}</span>}
              </span>
              {c.summary && <span className="sum">({c.summary})</span>}
            </li>
          );
        })}
      </ul>
    </article>
  );
}
