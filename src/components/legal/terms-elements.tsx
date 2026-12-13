import type { ReactNode } from "react";
import Link from "next/link";

/** One numbered section. The number hangs in the margin on wide screens. */
export function TermsSection({
  id,
  index,
  title,
  lead,
  children,
}: {
  id: string;
  index: number;
  title: string;
  /** Opening statement, set larger. It is part of the terms, not a summary. */
  lead: ReactNode;
  children: ReactNode;
}) {
  return (
    <section
      id={id}
      aria-labelledby={`${id}-title`}
      className="scroll-mt-28 border-t border-navy/12 py-14 first:border-t-0 sm:py-20 lg:scroll-mt-12 xl:grid xl:grid-cols-[6.5rem_minmax(0,1fr)]"
    >
      <p
        aria-hidden="true"
        className="font-heading text-4xl leading-none font-medium tracking-[-0.04em] text-sky-ink sm:text-5xl"
      >
        {String(index).padStart(2, "0")}
      </p>
      <div className="mt-5 min-w-0 xl:mt-0">
        <h2
          id={`${id}-title`}
          className="max-w-[40rem] text-[1.75rem] leading-[1.15] font-bold text-balance text-navy sm:text-4xl"
        >
          {title}
        </h2>
        <p className="mt-5 max-w-[40rem] text-lg leading-8 text-pretty text-navy/85 sm:text-xl sm:leading-9">
          {lead}
        </p>
        <div className="mt-7 space-y-5 text-base leading-[1.8] text-[#3b4a5e] sm:text-[17px] [&_a]:font-medium [&_a]:text-navy [&_a]:underline [&_a]:decoration-sky [&_a]:decoration-2 [&_a]:underline-offset-4 [&_a]:transition-colors [&_a:hover]:text-sky-ink [&_strong]:text-navy [&>h3]:pt-4 [&>h3]:text-lg [&>h3]:font-semibold [&>h3]:text-navy [&>p]:max-w-[40rem] [&>ul]:max-w-[40rem]">
          {children}
        </div>
      </div>
    </section>
  );
}

/** Bulleted list with short route-line markers. */
export function TermsList({ children }: { children: ReactNode }) {
  return (
    <ul className="space-y-3 [&>li]:relative [&>li]:pl-7 [&>li]:before:absolute [&>li]:before:top-[0.85em] [&>li]:before:left-0 [&>li]:before:h-0.5 [&>li]:before:w-3.5 [&>li]:before:rounded-full [&>li]:before:bg-sky">
      {children}
    </ul>
  );
}

/** Closing links to the other policies. */
export function RelatedPolicies({
  items,
}: {
  items: { href: string; title: string; summary: string }[];
}) {
  return (
    <nav
      aria-labelledby="related-title"
      className="border-t border-navy/12 py-14 sm:py-20 xl:pl-[6.5rem]"
    >
      <h2 id="related-title" className="text-2xl font-bold text-navy">
        Read alongside this
      </h2>
      <ul className="mt-6 divide-y divide-navy/12 border-y border-navy/12">
        {items.map((item) => (
          <li key={item.href}>
            <Link href={item.href} className="group/policy flex items-center gap-5 py-5">
              <span className="min-w-0 flex-1 sm:grid sm:grid-cols-[13rem_1fr] sm:items-baseline sm:gap-6">
                <span className="block font-heading text-lg font-semibold text-navy transition-colors duration-200 group-hover/policy:text-sky-ink">
                  {item.title}
                </span>
                <span className="mt-1 block text-base leading-6 text-muted-foreground sm:mt-0">
                  {item.summary}
                </span>
              </span>
              <svg
                aria-hidden="true"
                viewBox="0 0 40 12"
                fill="none"
                className="h-3 w-10 shrink-0 text-sky-ink transition-transform duration-300 group-hover/policy:translate-x-1"
              >
                <path
                  d="M2 6h30"
                  stroke="currentColor"
                  strokeWidth="1.5"
                  strokeDasharray="1 4"
                  strokeLinecap="round"
                />
                <circle cx="36" cy="6" r="3" fill="currentColor" />
              </svg>
            </Link>
          </li>
        ))}
      </ul>
      <Link
        href="/legal"
        className="mt-6 inline-flex min-h-11 items-center font-semibold text-navy underline decoration-sky decoration-2 underline-offset-[6px]"
      >
        All legal documents
      </Link>
    </nav>
  );
}
