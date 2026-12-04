import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { KIND_LABEL } from "@/lib/core";
import { requireMember } from "@/lib/teamSession";
import {
  backlinks,
  categoryMembers,
  docsCitingSource,
  findDoc,
  getDocByTitle,
  getRev,
  getSourceByCode,
  memberNames,
  placeOf,
  renderWiki,
  searchWiki,
  viaLabel,
  type Doc,
} from "@/lib/wiki";
import { docPath, kst, namespaceOf, titleFromParams } from "@/lib/wikiText";
import { renderMd } from "@/lib/md";
import { DocHead } from "@/components/DocHead";
import { SideToc } from "@/components/SideToc";

export const dynamic = "force-dynamic";

type Props = { params: Promise<{ title: string[] }>; searchParams: Promise<{ rev?: string; from?: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  return { title: titleFromParams((await params).title) };
}

const when = kst;

export default async function DocPage({ params, searchParams }: Props) {
  const me = await requireMember();
  const canEdit = me.role !== "viewer";
  const title = titleFromParams((await params).title);
  const { rev: revParam, from } = await searchParams;
  const ns = namespaceOf(title);

  if (ns === "자료") return <SourcePage code={title.slice(3).trim()} />;

  const doc = await getDocByTitle(title);
  if (!doc) {
    const found = await findDoc(title);
    if (found) redirect(`${docPath(found.doc.title)}?from=${encodeURIComponent(title)}`);
    if (ns === "분류") return <CategoryPage title={title} doc={null} canEdit={canEdit} />;
    return <Missing title={title} canEdit={canEdit} />;
  }
  if (ns === "분류" && !revParam) return <CategoryPage title={title} doc={doc} canEdit={canEdit} />;

  // 옛 판 보기
  let body = doc.body_md;
  let shownRev = doc.rev;
  let revAt = doc.updated_at;
  if (revParam) {
    const r = await getRev(doc.id, Number(revParam));
    if (!r) notFound();
    body = r.body_md;
    shownRev = r.rev;
    revAt = r.created_at;
  }
  const old = shownRev !== doc.rev;
  const [{ html, toc, notes, categories }, place, links, names] = await Promise.all([
    renderWiki(body, { title: doc.title, editable: canEdit && !old }),
    placeOf(doc.code),
    backlinks(doc.title),
    memberNames([doc.updated_by]),
  ]);

  // 목차는 머리말(첫 제목 전) 다음에 — 나무위키처럼
  const cut = html.search(/<h[2-4] id="s-/);
  const lead = cut >= 0 ? html.slice(0, cut) : html;
  const rest = cut >= 0 ? html.slice(cut) : "";

  return (
    <article className="wk-doc wk-doc-wide" id="top">
      <DocHead title={doc.title} tab="doc" canEdit={canEdit} />
      {from && (
        <p className="wk-redirect">
          <b>{from}</b> 에서 넘어왔습니다.
        </p>
      )}
      {old && (
        <p className="wk-oldrev">
          r{shownRev} 판 ({when(revAt)}) 을 보고 있습니다. <Link href={docPath(doc.title)}>최신 판(r{doc.rev}) 보기</Link>
        </p>
      )}
      <p className="wk-meta">
        최근 수정 {when(doc.updated_at)} · r{doc.rev}
        {names.get(doc.updated_by ?? "") ? ` · ${names.get(doc.updated_by ?? "")}` : ""}
      </p>

      <div className={toc.length > 1 ? "wk-layout" : undefined}>
      <div className="wk-col">
      {place && <Infobox place={place} />}
      <div className="prose wk-body" dangerouslySetInnerHTML={{ __html: lead }} />
      {toc.length > 1 && (
        <nav className="wk-toc wk-toc-inline" id="toc" aria-label="목차">
          <div className="wk-toc-h">목차</div>
          <ol>
            {toc.map((t) => (
              <li key={t.id} className={`d${t.level}`}>
                <a href={`#${t.id}`}>
                  <span className="n">{t.num}</span> {t.text}
                </a>
              </li>
            ))}
          </ol>
        </nav>
      )}
      <div className="prose wk-body" dangerouslySetInnerHTML={{ __html: rest }} />

      {notes.length > 0 && (
        <section className="footnotes wk-notes">
          <ol>
            {notes.map((n) => (
              <li key={n.n} id={`fn-${n.n}`}>
                <span dangerouslySetInnerHTML={{ __html: n.html }} />
              </li>
            ))}
          </ol>
        </section>
      )}

      <div className="wk-cats">
        <b>분류</b>{" "}
        {categories.length ? (
          categories.map((c, i) => (
            <span key={c}>
              {i > 0 && " · "}
              <Link href={docPath(`분류:${c}`)}>{c}</Link>
            </span>
          ))
        ) : (
          <span className="muted">없음 — 본문에 [[분류:이름]] 을 적으면 분류에 들어갑니다</span>
        )}
      </div>

      <section className="wk-back" id="backlinks">
        <h2>이 문서를 가리키는 문서 ({links.length})</h2>
        {links.length ? (
          <ul>
            {links.map((t) => (
              <li key={t}>
                <Link href={docPath(t)}>{t}</Link>
              </li>
            ))}
          </ul>
        ) : (
          <p className="muted">아직 없음</p>
        )}
      </section>
      </div>
      {toc.length > 1 && (
        <aside className="wk-side">
          <SideToc toc={toc} />
        </aside>
      )}
      </div>
    </article>
  );
}

function Infobox({ place }: { place: NonNullable<Awaited<ReturnType<typeof placeOf>>> }) {
  const rows: [string, string | null][] = [
    ["코드", place.code],
    ["구분", KIND_LABEL[place.kind]],
    ["위치", place.address],
    ["지역", place.region],
    ["용도", place.use_type],
    ["다른 이름", place.aliases.length ? place.aliases.join(", ") : null],
  ];
  return (
    <aside className="wk-info">
      <table>
        <tbody>
          {rows
            .filter(([, v]) => v)
            .map(([k, v]) => (
              <tr key={k}>
                <th>{k}</th>
                <td>{k === "코드" ? <span className="code">{v}</span> : v}</td>
              </tr>
            ))}
        </tbody>
      </table>
    </aside>
  );
}

async function Missing({ title, canEdit }: { title: string; canEdit: boolean }) {
  const { docs } = await searchWiki(title, 10);
  return (
    <article className="wk-doc">
      <DocHead title={title} tab="doc" canEdit={canEdit} exists={false} />
      <div className="wk-missing">
        <p>
          <b>{title}</b> 문서가 아직 없습니다.
        </p>
        {canEdit && (
          <Link href={docPath(title, "/edit")} className="btn-inline">
            이 문서 만들기
          </Link>
        )}
      </div>
      {docs.length > 0 && (
        <>
          <h2 className="wk-h2">비슷한 문서</h2>
          <ul className="wk-results">
            {docs.map((d) => (
              <li key={d.title}>
                <Link href={docPath(d.title)}>{d.title}</Link>
                <p>{d.snippet}</p>
              </li>
            ))}
          </ul>
        </>
      )}
    </article>
  );
}

async function CategoryPage({ title, doc, canEdit }: { title: string; doc: Doc | null; canEdit: boolean }) {
  const name = title.replace(/^분류:\s*/, "");
  const [members, rendered] = await Promise.all([categoryMembers(name), doc ? renderWiki(doc.body_md, { title, editable: canEdit }) : null]);
  return (
    <article className="wk-doc">
      <DocHead title={title} tab="doc" canEdit={canEdit} exists={!!doc} />
      {rendered && <div className="prose wk-body" dangerouslySetInnerHTML={{ __html: rendered.html }} />}
      <h2 className="wk-h2">
        &lsquo;{name}&rsquo; 분류에 속한 문서 ({members.length})
      </h2>
      {members.length ? (
        <ul className="wk-catlist">
          {members.map((t) => (
            <li key={t}>
              <Link href={docPath(t)}>{t}</Link>
            </li>
          ))}
        </ul>
      ) : (
        <p className="muted">아직 없습니다. 문서 본문에 [[{title}]] 을 적으면 여기에 모입니다.</p>
      )}
    </article>
  );
}

async function SourcePage({ code }: { code: string }) {
  const s = await getSourceByCode(code);
  if (!s) notFound();
  const [citing, names] = await Promise.all([docsCitingSource(s.code), memberNames([s.collected_by])]);
  const via = viaLabel(s.via);
  return (
    <article className="wk-doc">
      <DocHead title={`자료:${s.code}`} tab="doc" canEdit={false} />
      <p className="wk-meta">
        {s.kind} · {names.get(s.collected_by ?? "") ?? "?"}
        {via ? ` (${via})` : ""} · {kst(s.created_at).slice(0, 10)} 등록{s.published_at ? ` · 원문 ${s.published_at}` : ""}
      </p>
      <h2 className="wk-src-title">{s.url && /^https?:/i.test(s.url) ? <a href={s.url} target="_blank" rel="noopener noreferrer">{s.title}</a> : s.title}</h2>
      <p>{s.summary}</p>
      {s.key_points.length > 0 && (
        <>
          <h3 className="wk-h3">핵심 내용</h3>
          <ul>
            {s.key_points.map((k, i) => (
              <li key={i}>{k}</li>
            ))}
          </ul>
        </>
      )}
      {s.content_md && (
        <details className="wk-src-body">
          <summary>본문</summary>
          <div className="prose" dangerouslySetInnerHTML={{ __html: renderMd(s.content_md) }} />
        </details>
      )}
      <section className="wk-back">
        <h2>이 자료를 인용한 문서 ({citing.length})</h2>
        {citing.length ? (
          <ul>
            {citing.map((t) => (
              <li key={t}>
                <Link href={docPath(t)}>{t}</Link>
              </li>
            ))}
          </ul>
        ) : (
          <p className="muted">아직 없음 — 문서 본문에 [{s.code}] 를 적으면 각주로 인용됩니다</p>
        )}
      </section>
    </article>
  );
}
