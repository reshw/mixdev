import Link from "next/link";
import { docPath, namespaceOf } from "@/lib/wikiText";

/** 문서 제목 + 문서 · 편집 · 역사 탭 */
export function DocHead({ title, tab, canEdit, exists = true }: { title: string; tab: "doc" | "edit" | "history" | "diff"; canEdit: boolean; exists?: boolean }) {
  const ns = namespaceOf(title);
  const name = ns ? title.slice(ns.length + 1) : title;
  return (
    <header className="wk-head">
      <h1>
        {ns && <span className="wk-ns">{ns}:</span>}
        <Link href={docPath(title)}>{name}</Link>
      </h1>
      <div className="wk-tabs">
        <Link href={docPath(title)} className={tab === "doc" ? "on" : ""}>
          문서
        </Link>
        {canEdit && ns !== "자료" && (
          <Link href={docPath(title, "/edit")} className={tab === "edit" ? "on" : ""}>
            {exists ? "편집" : "만들기"}
          </Link>
        )}
        {exists && ns !== "자료" && (
          <Link href={docPath(title, "/history")} className={tab === "history" || tab === "diff" ? "on" : ""}>
            역사
          </Link>
        )}
      </div>
    </header>
  );
}
