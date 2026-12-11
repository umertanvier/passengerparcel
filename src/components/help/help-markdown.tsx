import Link from "next/link";
import { InfoIcon } from "lucide-react";
import { parseHelpMarkdown, type Inline } from "@/lib/help-markdown";

/**
 * Renders a Travel Help article. Works on the server and in the admin
 * editor's live preview. Text is always rendered as text (never as HTML).
 */
export function HelpMarkdown({ source }: { source: string }) {
  const blocks = parseHelpMarkdown(source);
  return (
    <div className="space-y-5 text-base leading-7 text-foreground/85">
      {blocks.map((b, i) => {
        switch (b.type) {
          case "heading":
            return b.level === 2 ? (
              <h2 key={i} className="pt-3 text-xl font-semibold text-navy">
                <Inlines content={b.content} />
              </h2>
            ) : (
              <h3 key={i} className="pt-2 text-lg font-semibold text-navy">
                <Inlines content={b.content} />
              </h3>
            );
          case "paragraph":
            return (
              <p key={i}>
                <Inlines content={b.content} />
              </p>
            );
          case "list": {
            const ListTag = b.ordered ? "ol" : "ul";
            return (
              <ListTag key={i} className={b.ordered ? "list-decimal space-y-2 pl-6" : "space-y-2"}>
                {b.items.map((item, j) =>
                  b.ordered ? (
                    <li key={j}>
                      <Inlines content={item} />
                    </li>
                  ) : (
                    <li key={j} className="flex gap-3">
                      <span
                        aria-hidden="true"
                        className="mt-2.5 size-1.5 shrink-0 rounded-full bg-sky"
                      />
                      <span>
                        <Inlines content={item} />
                      </span>
                    </li>
                  ),
                )}
              </ListTag>
            );
          }
          case "callout":
            return (
              <div
                key={i}
                className="flex gap-3 rounded-2xl border border-sky/30 bg-sky-mist/60 p-4 text-navy"
              >
                <InfoIcon className="mt-1 size-4 shrink-0" aria-hidden="true" />
                <p>
                  <Inlines content={b.content} />
                </p>
              </div>
            );
        }
      })}
    </div>
  );
}

function Inlines({ content }: { content: Inline[] }) {
  return content.map((c, i) => {
    if (c.type === "strong")
      return (
        <strong key={i} className="font-semibold text-navy">
          {c.text}
        </strong>
      );
    if (c.type === "link") {
      const cls = "font-medium text-navy underline decoration-sky underline-offset-4";
      return c.href.startsWith("/") ? (
        <Link key={i} href={c.href} className={cls}>
          {c.text}
        </Link>
      ) : (
        <a key={i} href={c.href} className={cls} target="_blank" rel="noopener noreferrer">
          {c.text}
        </a>
      );
    }
    return <span key={i}>{c.text}</span>;
  });
}
