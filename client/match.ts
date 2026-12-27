export const normalize = (s: string) => s.replace(/\s+/g, " ").trim();
export function align(titles: string[], labels: string[]) {
  const a = titles.map(normalize),
    b = labels.map(normalize);
  const fits = (s: string, l: string) =>
    s === l ||
    (l.length >= 20 && s.startsWith(l.replace(/…$|\.\.\.$/, "").trim()));
  if (a.length === b.length && a.every((s, i) => fits(s, b[i])))
    return a.map((_, i) => i);
  // A missing or delayed tab must not disable unrelated turns.
  const matches = b.map((label) =>
    a.flatMap((s, j) => (fits(s, label) ? [j] : []))
  );
  const result = a.map(() => -1);
  for (let i = 0; i < matches.length; i++) {
    const [j] = matches[i];
    if (matches[i].length === 1) result[j] = result[j] === -1 ? i : -2;
  }
  return result;
}
