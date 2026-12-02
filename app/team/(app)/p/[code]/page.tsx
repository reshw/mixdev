import Link from "next/link";
import { notFound } from "next/navigation";
import { KIND_LABEL, UserError, getPlace, sectionView, type WikiBlock } from "@/lib/core";
import { requireMember } from "@/lib/teamSession";
import { renderMd } from "@/lib/md";

export const dynamic = "force-dynamic";

export default async function PlacePage({ params }: { params: Promise<{ code: string }> }) {
  const me = await requireMember();
  const canWrite = me.role !== "viewer";
  const { code } = await params;
  let data;
  try {
    data = await getPlace(decodeURIComponent(code));
  } catch (e) {
    if (e instanceof UserError) notFound();
    throw e;
  }
  const { place, wiki, sources, names, sections } = data;
  const srcById = new Map(sources.map((s) => [s.id, s]));
  const renderBlock = (b: WikiBlock) => (
                  <div key={b.id} className="block">
                    <div className="block-meta">
                      {b.op === "replace" && <b className="op-replace">고쳐씀 </b>}rev {b.rev} · {names.get(b.author_id ?? "") ?? "?"} · {b.created_at.slice(0, 10)}
                      {b.via && <> · {b.via}</>}
                      {b.source_ids.length > 0 && (
                        <>
                          {" · 출처 "}
                          {b.source_ids.map((id, i) => {
                            const s = srcById.get(id);
                            return (
                              <span key={id}>
                                {i > 0 && ", "}
                                <a href={`#${s?.code ?? id}`} className="code">{s?.code ?? `#${id}`}</a>
                              </span>
                            );
                          })}
                        </>
                      )}
                    </div>
                    <div className="prose" dangerouslySetInnerHTML={{ __html: renderMd(b.body_md) }} />
                  </div>
                
  );

  return (
    <>
      <div style={{ marginTop: 32 }}>
        <span className={`chip ${place.kind}`}>{KIND_LABEL[place.kind]}</span> <span className="code muted">{place.code}</span>
      </div>
      <h1>{place.name}</h1>
      <p className="muted">
        {[place.address, place.region, place.use_type].filter(Boolean).join(" · ")}
        {place.aliases.length > 0 && <> · 별칭 {place.aliases.join(", ")}</>}
      </p>
      {place.description && <p>{place.description}</p>}

      <div className="two-col">
        <article>
          {sections.map((sec) => {
            const view = sectionView(wiki.filter((b) => b.section === sec));
            return (
              <section key={sec} id={sec} className="section">
                <h2>{sec}</h2>
                {canWrite && (
                  <div className="sec-actions">
                    <Link href={`/team/p/${place.code}/edit?section=${encodeURIComponent(sec)}&mode=append`}>+ 이어쓰기</Link>
                    {view.current.length > 0 && <Link href={`/team/p/${place.code}/edit?section=${encodeURIComponent(sec)}&mode=replace`}>고쳐쓰기</Link>}
                  </div>
                )}
                {view.current.length === 0 && <div className="empty-sec">비어 있음</div>}
                {view.current.map(renderBlock)}
                {view.history.length > 0 && (
                  <details className="sec-history">
                    <summary>이전 기록 {view.history.length}개 (고쳐쓰기로 대체됨)</summary>
                    {view.history.map(renderBlock)}
                  </details>
                )}
              </section>
            );
          })}

          <section className="section" id="sources" style={{ marginBottom: 64 }}>
            <h2>연결된 자료 ({sources.length})</h2>
            {sources.length === 0 && <div className="empty-sec">아직 없음</div>}
            {sources.map((s) => (
              <div key={s.id} id={s.code} className="src">
                <div>
                  <span className="code muted">{s.code}</span> <span className="chip" style={{ color: "var(--ink-3)" }}>{s.kind}</span>{" "}
                  <span className="src-title">
                    {s.url ? (
                      <a href={/^https?:/i.test(s.url) ? s.url : "#"} target="_blank" rel="noopener noreferrer">{s.title}</a>
                    ) : (
                      s.title
                    )}
                  </span>
                </div>
                <div className="muted">
                  {names.get(s.collected_by ?? "") ?? "?"} · {s.created_at.slice(0, 10)}
                  {s.published_at && <> · 발행 {s.published_at}</>}
                </div>
                <div>{s.summary}</div>
                {s.key_points.length > 0 && (
                  <ul>
                    {s.key_points.map((k, i) => (
                      <li key={i}>{k}</li>
                    ))}
                  </ul>
                )}
                {s.content_md && (
                  <details>
                    <summary className="muted">본문</summary>
                    <div className="prose" dangerouslySetInnerHTML={{ __html: renderMd(s.content_md) }} />
                  </details>
                )}
              </div>
            ))}
          </section>
        </article>

        <aside>
          <nav className="toc">
            <div className="eyebrow">목차</div>
            {sections.map((sec) => {
              const n = sectionView(wiki.filter((b) => b.section === sec)).current.length;
              return (
                <a key={sec} href={`#${encodeURIComponent(sec)}`} className={n ? "" : "empty"}>
                  {sec} {n > 0 && <span className="muted">({n})</span>}
                </a>
              );
            })}
            <a href="#sources">연결된 자료 <span className="muted">({sources.length})</span></a>
            <div style={{ marginTop: 16 }}>
              <Link href="/team" className="muted">← 전체 현장</Link>
            </div>
          </nav>
        </aside>
      </div>
    </>
  );
}
