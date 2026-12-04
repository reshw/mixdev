"use client";
// 문서 오른쪽에 붙어 따라오는 목차 — 지금 읽는 문단을 표시한다.
import { useEffect, useState } from "react";

type Item = { id: string; num: string; level: number; text: string };

export function SideToc({ toc }: { toc: Item[] }) {
  const [active, setActive] = useState<string | null>(toc[0]?.id ?? null);

  useEffect(() => {
    const els = toc.map((t) => document.getElementById(t.id)).filter((e): e is HTMLElement => !!e);
    if (!els.length) return;
    const onScroll = () => {
      // 화면 위쪽(상단 바 아래)을 지난 마지막 제목이 지금 문단
      const line = 96;
      let cur = els[0].id;
      for (const el of els) {
        if (el.getBoundingClientRect().top - line <= 0) cur = el.id;
        else break;
      }
      setActive(cur);
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, [toc]);

  return (
    <nav className="wk-side-toc" aria-label="목차">
      <div className="wk-side-h">목차</div>
      <ol>
        {toc.map((t) => (
          <li key={t.id} className={`d${t.level}${t.id === active ? " on" : ""}`}>
            <a href={`#${t.id}`} aria-current={t.id === active ? "location" : undefined}>
              <span className="n">{t.num}</span> {t.text}
            </a>
          </li>
        ))}
      </ol>
      <a href="#top" className="wk-side-top">
        ↑ 맨 위로
      </a>
    </nav>
  );
}
