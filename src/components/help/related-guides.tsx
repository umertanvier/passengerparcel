import Link from "next/link";
import { ChevronRightIcon } from "lucide-react";
import { getDb } from "@/db";
import { listPublishedArticles } from "@/server/help/service";

/** Links to other published guides, in the order given. Unpublished ones are left out. */
export async function RelatedGuides({ slugs }: { slugs: readonly string[] }) {
  if (slugs.length === 0) return null;
  const published = await listPublishedArticles(getDb());
  const guides = slugs.flatMap((slug) => published.find((a) => a.slug === slug) ?? []);
  if (guides.length === 0) return null;
  return (
    <nav aria-labelledby="related-guides">
      <h2 id="related-guides" className="text-2xl font-semibold text-navy">
        Related guides
      </h2>
      <ul className="mt-4 grid gap-3">
        {guides.map((g) => (
          <li key={g.slug}>
            <Link
              href={`/help/${g.slug}`}
              className="group flex items-center justify-between gap-4 rounded-2xl border bg-card px-5 py-4 transition-colors hover:border-sky hover:bg-sky-mist/50"
            >
              <span>
                <span className="block font-semibold text-navy">{g.title}</span>
                <span className="mt-0.5 block text-sm text-muted-foreground">{g.summary}</span>
              </span>
              <ChevronRightIcon
                aria-hidden="true"
                className="size-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5"
              />
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
