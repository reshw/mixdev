// 줄 단위 비교 (LCS). 글 수정 이력에서 '무엇이 바뀌었나' 를 보여 주는 용도라 단순하게.
export type DiffLine = { op: "same" | "add" | "del"; text: string };

export function diffLines(a: string, b: string): DiffLine[] {
  const x = a.replace(/\r\n/g, "\n").split("\n");
  const y = b.replace(/\r\n/g, "\n").split("\n");
  const n = x.length;
  const m = y.length;
  // 너무 큰 글은 통째로 바뀐 것으로 (메모리 보호)
  if (n * m > 4_000_000) return [...x.map((t) => ({ op: "del" as const, text: t })), ...y.map((t) => ({ op: "add" as const, text: t }))];
  const L: Uint32Array[] = Array.from({ length: n + 1 }, () => new Uint32Array(m + 1));
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) L[i][j] = x[i] === y[j] ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1]);
  const out: DiffLine[] = [];
  let i = 0;
  let j = 0;
  while (i < n && j < m) {
    if (x[i] === y[j]) {
      out.push({ op: "same", text: x[i] });
      i++;
      j++;
    } else if (L[i + 1][j] >= L[i][j + 1]) out.push({ op: "del", text: x[i++] });
    else out.push({ op: "add", text: y[j++] });
  }
  while (i < n) out.push({ op: "del", text: x[i++] });
  while (j < m) out.push({ op: "add", text: y[j++] });
  return out;
}

/** 바뀐 곳 주변만 남기고 같은 줄 묶음은 접는다 */
export function foldDiff(lines: DiffLine[], context = 2): (DiffLine | { op: "fold"; count: number })[] {
  const keep = lines.map((l, i) => l.op !== "same" || lines.slice(Math.max(0, i - context), i + context + 1).some((k) => k.op !== "same"));
  const out: (DiffLine | { op: "fold"; count: number })[] = [];
  let skipped = 0;
  lines.forEach((l, i) => {
    if (keep[i]) {
      if (skipped) out.push({ op: "fold", count: skipped });
      skipped = 0;
      out.push(l);
    } else skipped++;
  });
  if (skipped) out.push({ op: "fold", count: skipped });
  return out;
}
