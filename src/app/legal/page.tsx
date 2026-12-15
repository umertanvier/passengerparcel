import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRightIcon } from "lucide-react";
import { brand } from "@/config/brand.config";
import { LEGAL_PUBLISHED, legalGroups } from "@/content/legal";
import { pageMetadata } from "@/lib/seo";

const description = `Every policy that applies when you use ${brand.name}, in plain words and in one place.`;

export const metadata: Metadata = pageMetadata({
  title: "Legal Centre: terms, fees, privacy and listing rules",
  description: `All the policies for using ${brand.name} in one place: terms, listing rules, prohibited items, fees and refunds, privacy, cookies and disputes.`,
  path: "/legal",
});

export default function LegalCentrePage() {
  return (
    <div className="bg-[#fbfaf7] text-navy">
      <div className="bg-navy-deep text-white">
        <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6 sm:py-24 lg:px-8">
          <h1 className="max-w-3xl text-[2.75rem] leading-[1.02] font-extrabold tracking-[-0.035em] text-balance sm:text-7xl">
            Legal Centre
          </h1>
          <p className="mt-6 max-w-xl text-lg leading-8 text-white/80 sm:text-xl sm:leading-9">
            {description}
          </p>
          <p className="mt-8 text-sm text-white/70">
            Last updated{" "}
            <time dateTime={LEGAL_PUBLISHED.iso} className="font-semibold text-white">
              {LEGAL_PUBLISHED.label}
            </time>
          </p>
        </div>
      </div>

      <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 sm:py-16 lg:px-8">
        {legalGroups.map((g) => (
          <section
            key={g.title}
            aria-labelledby={`group-${g.docs[0].slug}`}
            className="grid gap-x-16 gap-y-4 border-t border-navy/15 py-10 first:border-t-0 sm:py-14 lg:grid-cols-[4fr_8fr]"
          >
            <h2
              id={`group-${g.docs[0].slug}`}
              className="text-2xl font-bold tracking-[-0.025em] sm:text-3xl"
            >
              {g.title}
            </h2>
            <ul className="divide-y divide-navy/12">
              {g.docs.map((d) => (
                <li key={d.slug}>
                  <Link
                    href={`/legal/${d.slug}`}
                    className="group/doc flex items-center gap-6 py-5"
                  >
                    <span className="min-w-0 flex-1">
                      <span className="block font-heading text-xl font-semibold transition-colors group-hover/doc:text-sky-ink">
                        {d.title}
                      </span>
                      <span className="mt-1 block text-base leading-7 text-navy/75">
                        {d.summary}
                      </span>
                    </span>
                    <ArrowRightIcon
                      aria-hidden="true"
                      className="size-5 shrink-0 text-sky-ink transition-transform duration-300 group-hover/doc:translate-x-1"
                    />
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ))}
        <p className="border-t border-navy/15 pt-8 text-base leading-7 text-navy/80">
          Something unclear?{" "}
          <Link
            href="/contact"
            className="font-semibold text-navy underline decoration-sky decoration-2 underline-offset-4"
          >
            Ask our support team
          </Link>
          .
        </p>
      </div>
    </div>
  );
}
