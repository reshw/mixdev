import Link from "next/link";
import { notFound } from "next/navigation";
import { getArticle, listArticleRevs, memberNames } from "@/lib/core";
import { diffLines, foldDiff } from "@/lib/diff";

export const dynamic = "force-dynamic";

export default async function ArticleDiff({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ rev?: string }> }) {
  const id = Number((await params).id);
  const rev = Number((await searchParams).rev);
  const a = Number.isInteger(id) ? await getArticle(id) : null;
  if (!a) notFound();
  const revs = await listArticleRevs(id);
  const old = revs.find((r) => r.rev === rev);
  if (!old) notFound();
  // 다음 판: 이력에 있으면 그것, 없으면 지금 글
  const nextRev = revs.find((r) => r.rev === rev + 1);
  const next = nextRev ? { title: nextRev.title, dek: nextRev.dek, body_md: nextRev.body_md } : { title: a.title, dek: a.dek, body_md: a.body_md };
  const names = await memberNames([old.editor_id]);

  const head = (t: string, d: string | null) => `# ${t}\n${d ?? ""}`;
  const lines = foldDiff([...diffLines(head(old.title, old.dek), head(next.title, next.dek)), { op: "same", text: "" }, ...diffLines(old.body_md, next.body_md)]);
  const added = lines.filter((l) => l.op === "add").length;
  const removed = lines.filter((l) => l.op === "del").length;

  return (
    <div style={{ marginBottom: 64, maxWidth: 900 }}>
      <div className="eyebrow" style={{ marginTop: 24 }}>
        #{a.id} {a.title}
      </div>
      <h1>
        rev {rev} → {rev + 1}
      </h1>
      <p className="muted">
        {names.get(old.editor_id ?? "") ?? "?"} · {old.created_at.slice(0, 16).replace("T", " ")}
        {old.via ? ` · ${old.via}` : ""}
        {old.note ? ` · “${old.note}”` : ""} · <span className="diff-add-c">+{added}</span> <span className="diff-del-c">−{removed}</span> 줄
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
      <p style={{ marginTop: 16 }}>
        <Link href={`/team/articles/${a.id}`}>← 글로 돌아가기</Link>
      </p>
    </div>
  );
}
