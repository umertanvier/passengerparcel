/**
 * A deliberately small Markdown subset for Travel Help articles. Staff write
 * articles in the admin editor; this parser turns them into plain data that a
 * React component renders, so no HTML from the database ever reaches the page.
 *
 * Supported:
 *   ## Heading / ### Smaller heading
 *   - bullet item          1. numbered item
 *   > Callout (an important note)
 *   **bold** and [link text](https://… or /path)
 *   Blank lines separate paragraphs.
 */

export type Inline =
  | { type: "text"; text: string }
  | { type: "strong"; text: string }
  | { type: "link"; text: string; href: string };

export type Block =
  | { type: "heading"; level: 2 | 3; content: Inline[] }
  | { type: "paragraph"; content: Inline[] }
  | { type: "list"; ordered: boolean; items: Inline[][] }
  | { type: "callout"; content: Inline[] };

/** Only https links and site-relative paths are allowed. Anything else stays plain text. */
export function safeHref(href: string): string | null {
  const h = href.trim();
  if (/^\/(?!\/)[^\s]*$/.test(h)) return h;
  try {
    const u = new URL(h);
    return u.protocol === "https:" ? u.toString() : null;
  } catch {
    return null;
  }
}

const INLINE = /\*\*(.+?)\*\*|\[([^\]]+)\]\(([^)\s]+)\)/g;

export function parseInline(text: string): Inline[] {
  const out: Inline[] = [];
  let last = 0;
  const push = (node: Inline) => {
    const prev = out.at(-1);
    if (node.type === "text" && prev?.type === "text") prev.text += node.text;
    else if (node.type !== "text" || node.text) out.push(node);
  };
  for (const m of text.matchAll(INLINE)) {
    push({ type: "text", text: text.slice(last, m.index) });
    if (m[1] !== undefined) push({ type: "strong", text: m[1] });
    else {
      const href = safeHref(m[3]);
      push(href ? { type: "link", text: m[2], href } : { type: "text", text: m[0] });
    }
    last = m.index + m[0].length;
  }
  push({ type: "text", text: text.slice(last) });
  return out;
}

export function parseHelpMarkdown(source: string): Block[] {
  const blocks: Block[] = [];
  let para: string[] = [];
  let list: { ordered: boolean; items: string[] } | null = null;
  let callout: string[] = [];

  const flush = () => {
    if (para.length) blocks.push({ type: "paragraph", content: parseInline(para.join(" ")) });
    if (list)
      blocks.push({ type: "list", ordered: list.ordered, items: list.items.map(parseInline) });
    if (callout.length) blocks.push({ type: "callout", content: parseInline(callout.join(" ")) });
    para = [];
    list = null;
    callout = [];
  };

  for (const raw of source.replace(/\r\n?/g, "\n").split("\n")) {
    const line = raw.trim();
    if (!line) {
      flush();
      continue;
    }
    const heading = /^(#{2,3})\s+(.+)$/.exec(line);
    if (heading) {
      flush();
      blocks.push({
        type: "heading",
        level: heading[1].length as 2 | 3,
        content: parseInline(heading[2]),
      });
      continue;
    }
    const bullet = /^[-*]\s+(.+)$/.exec(line);
    const numbered = /^\d+[.)]\s+(.+)$/.exec(line);
    if (bullet || numbered) {
      const ordered = Boolean(numbered);
      if (!list || list.ordered !== ordered) {
        flush();
        list = { ordered, items: [] };
      }
      list.items.push((bullet ?? numbered)![1]);
      continue;
    }
    const quote = /^>\s?(.*)$/.exec(line);
    if (quote) {
      if (!callout.length) flush();
      callout.push(quote[1]);
      continue;
    }
    if (list) {
      // A plain line straight after a list item continues that item.
      list.items[list.items.length - 1] += ` ${line}`;
      continue;
    }
    if (callout.length) flush();
    para.push(line);
  }
  flush();
  return blocks;
}

/** Plain text for search snippets and meta descriptions. */
export function inlineText(content: Inline[]) {
  return content.map((c) => c.text).join("");
}
