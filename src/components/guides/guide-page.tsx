import type { ReactNode } from "react";
import Link from "next/link";
import { PageHero, Prose } from "@/components/marketing/page-hero";
import { Section } from "@/components/marketing/section";
import { JsonLd } from "@/components/seo/json-ld";
import { GUIDES_PATH, guideList, routeList, type GuideInfo } from "@/content/guides";
import { formatDate } from "@/lib/format";
import { article, breadcrumbs } from "@/lib/structured-data";

/** Shared layout for guides: heading, sourced text, the date checked, and what to read next. */
export function GuidePage({
  guide,
  intro,
  children,
}: {
  guide: GuideInfo;
  intro: ReactNode;
  children: ReactNode;
}) {
  return (
    <>
      <JsonLd data={article({ ...guide, title: guide.heading, updated: guide.checked })} />
      <JsonLd
        data={breadcrumbs([
          { name: "Guides", path: GUIDES_PATH },
          { name: guide.heading, path: guide.path },
        ])}
      />
      <PageHero eyebrow="Guide" title={guide.heading} description={intro} />
      <Section>
        <Prose>{children}</Prose>
        <CheckedNote checked={guide.checked} />
        <MoreGuides current={guide.path} />
      </Section>
    </>
  );
}

export function CheckedNote({ checked }: { checked: string }) {
  return (
    <p className="mt-12 max-w-3xl rounded-2xl border bg-card p-5 text-sm leading-6 text-muted-foreground">
      Sources checked on {formatDate(checked, "long")}. Rules and prices change, so read the linked
      page before you rely on anything here. This is general information, not legal advice. Seen
      something out of date?{" "}
      <Link href="/contact" className="font-medium text-navy underline underline-offset-4">
        Tell us
      </Link>
      .
    </p>
  );
}

export function MoreGuides({ current }: { current?: string }) {
  const others = [...guideList, ...routeList].filter((g) => g.path !== current);
  return (
    <nav aria-labelledby="more-guides" className="mt-12 max-w-3xl">
      <h2 id="more-guides" className="text-2xl font-semibold text-navy">
        Read next
      </h2>
      <ul className="mt-4 grid gap-3">
        {others.map((g) => (
          <li key={g.path}>
            <Link
              href={g.path}
              className="block rounded-2xl border bg-card px-5 py-4 font-semibold text-navy transition-colors hover:border-sky hover:bg-sky-mist/50"
            >
              {g.heading}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}

/**
 * A table that becomes a stacked list on a phone, so nothing is cut off. The
 * roles keep it a table for screen readers, which otherwise lose it when the
 * rows stop being displayed as one.
 */
export function GuideTable({
  caption,
  head,
  rows,
}: {
  caption: string;
  head: readonly string[];
  rows: readonly (readonly ReactNode[])[];
}) {
  return (
    <div className="not-prose my-8 overflow-hidden rounded-2xl border bg-card">
      <table role="table" className="block w-full text-left text-sm leading-6 sm:table">
        <caption className="sr-only">{caption}</caption>
        <thead role="rowgroup" className="sr-only bg-muted text-navy sm:not-sr-only">
          <tr role="row">
            {head.map((h) => (
              <th key={h} role="columnheader" scope="col" className="px-4 py-3 font-semibold">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody role="rowgroup" className="block sm:table-row-group">
          {rows.map((cells, r) => (
            <tr
              key={r}
              role="row"
              className="block border-t px-4 py-4 align-top first:border-t-0 sm:table-row sm:p-0 sm:first:border-t"
            >
              {cells.map((c, i) =>
                i === 0 ? (
                  <th
                    key={i}
                    role="rowheader"
                    scope="row"
                    className="block text-base font-semibold text-navy sm:table-cell sm:px-4 sm:py-3 sm:text-sm"
                  >
                    {c}
                  </th>
                ) : (
                  <td
                    key={i}
                    role="cell"
                    className="mt-1 block text-foreground/90 sm:mt-0 sm:table-cell sm:px-4 sm:py-3"
                  >
                    <span className="text-muted-foreground sm:hidden" aria-hidden="true">
                      {head[i]}:{" "}
                    </span>
                    {c}
                  </td>
                ),
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** A link to a source: another site, or one of our own pages. */
export function Source({ href, children }: { href: string; children: ReactNode }) {
  const className = "font-medium text-navy underline decoration-sky underline-offset-4";
  if (href.startsWith("/"))
    return (
      <Link href={href} className={className}>
        {children}
      </Link>
    );
  return (
    <a href={href} className={className} rel="noopener">
      {children}
    </a>
  );
}
