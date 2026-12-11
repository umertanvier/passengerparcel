import { ExternalLinkIcon } from "lucide-react";
import { LINK_CATEGORIES, LINK_CATEGORY_LABELS, type LinkCategory } from "@/lib/help";
import { ReviewStamp } from "./review-stamp";

type HelpLinkRow = {
  id: string;
  category: LinkCategory;
  title: string;
  url: string;
  description: string | null;
  lastReviewedAt: Date | null;
};

/** Official links, grouped by category, each with its review date. */
export function HelpLinkList({ links, now }: { links: HelpLinkRow[]; now: Date }) {
  const groups = LINK_CATEGORIES.map((c) => ({
    category: c,
    links: links.filter((l) => l.category === c),
  })).filter((g) => g.links.length);
  return (
    <div className="space-y-6">
      {groups.map((g) => (
        <div key={g.category}>
          {groups.length > 1 && (
            <h3 className="mb-2 text-sm font-semibold tracking-wide text-muted-foreground uppercase">
              {LINK_CATEGORY_LABELS[g.category]}
            </h3>
          )}
          <ul className="grid gap-3 sm:grid-cols-2">
            {g.links.map((l) => (
              <li key={l.id} className="rounded-2xl border bg-white p-4">
                <a
                  href={l.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-start gap-1.5 font-medium text-navy hover:underline"
                >
                  {l.title}
                  <ExternalLinkIcon className="mt-1 size-3.5 shrink-0" aria-hidden="true" />
                </a>
                {l.description && (
                  <p className="mt-1 text-sm text-muted-foreground">{l.description}</p>
                )}
                <p className="mt-1 truncate text-xs text-muted-foreground">
                  {new URL(l.url).hostname}
                </p>
                <ReviewStamp lastReviewedAt={l.lastReviewedAt} now={now} className="mt-2" />
              </li>
            ))}
          </ul>
        </div>
      ))}
    </div>
  );
}
