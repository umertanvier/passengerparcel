/** Search for the Travel Help page. Pure functions, so they're easy to test. */

export type Searchable = { title: string; summary: string; keywords: string; text: string };

const STOP_WORDS = new Set(
  "a an and are at be can do does for from get have help how i if in is it me my need of on or should the to was what when where which who why will with you your".split(
    " ",
  ),
);

/** "Café – Lost bags?" → ["cafe", "lost", "bags"] */
export function words(text: string): string[] {
  return text
    .normalize("NFKD")
    .replace(/[̀-ͯ’']/g, "")
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter(Boolean);
}

/** Plurals count as the same word: "batteries" and "battery", "bags" and "bag". */
const singular = (w: string) =>
  w.length > 4 && w.endsWith("ies")
    ? `${w.slice(0, -3)}y`
    : w.length > 3 && w.endsWith("s") && !w.endsWith("ss")
      ? w.slice(0, -1)
      : w;

/** True if `a` becomes `b` with one letter added, removed, changed or swapped. */
function oneSlip(a: string, b: string) {
  if (Math.abs(a.length - b.length) > 1 || a === b) return a === b;
  let i = 0;
  while (i < a.length && a[i] === b[i]) i++;
  const [ra, rb] = [a.slice(i), b.slice(i)];
  return (
    ra.slice(1) === rb ||
    ra === rb.slice(1) ||
    ra.slice(1) === rb.slice(1) ||
    (ra[0] === rb[1] && ra[1] === rb[0] && ra.slice(2) === rb.slice(2))
  );
}

/** How well one typed word matches a piece of text: 0 (no) to 1 (the exact word). */
function match(term: string, text: string[]) {
  let best = 0;
  for (const w of text) {
    if (w === term) return 1;
    if (term.length >= 2 && w.startsWith(term)) best = Math.max(best, 0.7);
    else if (term.length >= 5 && oneSlip(term, w)) best = Math.max(best, 0.4);
  }
  return best;
}

/**
 * Entries that match every meaningful word typed, best first. A match in the
 * title counts most, then the keywords, the summary and the rest of the text.
 */
export function searchHelp<T extends Searchable>(entries: readonly T[], query: string): T[] {
  const typed = words(query);
  const meaningful = typed.filter((w) => !STOP_WORDS.has(w));
  const terms = (meaningful.length ? meaningful : typed).map(singular);
  if (!terms.length) return [];

  return entries
    .map((item, order) => {
      const fields = (
        [
          [item.title, 10],
          [item.keywords, 6],
          [item.summary, 3],
          [item.text, 1],
        ] as const
      ).map(([text, weight]) => ({ text: words(text).map(singular), weight }));
      let score = 0;
      for (const term of terms) {
        const best = Math.max(...fields.map((f) => match(term, f.text) * f.weight));
        if (!best) return { item, order, score: 0 };
        score += best;
      }
      return { item, order, score };
    })
    .filter((r) => r.score > 0)
    .sort((a, b) => b.score - a.score || a.order - b.order)
    .map((r) => r.item);
}
