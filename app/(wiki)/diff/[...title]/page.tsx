import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { DocHead } from "@/components/DocHead";
import { diffLines, foldDiff } from "@/lib/diff";
import { requireMember } from "@/lib/teamSession";
import { getDocByTitle, getRev, memberNames, viaLabel } from "@/lib/wiki";
import { docPath, kst, titleFromParams } from "@/lib/wikiText";

export const dynamic = "force-dynamic";

type Props = { params: Promise<{ title: string[] }>; searchParams: Promise<{ rev?: string; old?: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  return { title: `${titleFromParams((await params).title)} (비교)` };
}

/** r(old) → r(rev). old 를 안 주면 바로 앞 판과 비교 */
export default async function DiffPage({ params, searchParams }: Props) {
  const me = await requireMember();
  const title = titleFromParams((await params).title);
  const sp = await searchParams;
  const doc = await getDocByTitle(title);
  if (!doc) notFound();
  const rev = Number(sp.rev ?? doc.rev);
  const oldRev = Number(sp.old ?? rev - 1);
  const [a, b] = await Promise.all([getRev(doc.id, oldRev), getRev(doc.id, rev)]);
  if (!a || !b) notFound();
  const names = await memberNames([b.editor_id]);
  const via = viaLabel(b.via);
  const lines = foldDiff(diffLines(a.body_md, b.body_md));
  const added = lines.filter((l) => l.op === "add").length;
  const removed = lines.filter((l) => l.op === "del").length;

  return (
    <article className="wk-doc">
      <DocHead title={title} tab="diff" canEdit={me.role !== "viewer"} />
      <p className="wk-meta">
        <Link href={`${docPath(title)}?rev=${a.rev}`}>r{a.rev}</Link> → <Link href={`${docPath(title)}?rev=${b.rev}`}>r{b.rev}</Link> ·{" "}
        {names.get(b.editor_id ?? "") ?? "?"}
        {via ? ` · ${via}` : ""} · {kst(b.created_at)}
        {b.summary ? ` · “${b.summary}”` : ""} · <span className="diff-add-c">+{added}</span> <span className="diff-del-c">−{removed}</span> 줄
      </p>
      <div className="diff">
        {lines.map((l, i) =>
          l.op === "fold" ? (
            <div key={i} className="diff-fold">
              ⋯ 같은 줄 {l.count}개
            </div>
          ) : (
            <div key={i} className={`diff-${l.op}`}>
              <span className="diff-mark">{l.op === "add" ? "+" : l.op === "del" ? "−" : " "}</span>
              {l.text || " "}
            </div>
          ),
        )}
      </div>
      <p className="wk-pager">
        {a.rev > 1 && <Link href={`${docPath(title, "/diff")}?rev=${a.rev}`}>← 이전 변경</Link>}
        {b.rev < doc.rev && <Link href={`${docPath(title, "/diff")}?rev=${b.rev + 1}`}>다음 변경 →</Link>}
      </p>
    </article>
  );
}
