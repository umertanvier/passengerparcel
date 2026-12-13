import type { ReactNode } from "react";
import Link from "next/link";
import type { LegalDate } from "@/content/legal";
import { cn } from "@/lib/utils";
import { PrintButton } from "./print-button";

/**
 * Opening of a legal document: the title set over a quiet flight-route
 * drawing, closed by a boarding-pass strip with the document's details.
 */
export function TermsHero({
  title,
  intro,
  effective,
  updated,
  sections,
}: {
  title: string;
  intro: string;
  effective: LegalDate;
  updated: LegalDate;
  sections: number;
}) {
  return (
    <div className="relative isolate overflow-hidden bg-navy-deep text-white">
      <div
        aria-hidden="true"
        className="absolute inset-0 -z-10 bg-[radial-gradient(60rem_34rem_at_88%_10%,rgba(56,163,224,0.22),transparent_65%),linear-gradient(180deg,var(--navy-deep),var(--navy))]"
      />
      <RouteDrawing />

      <div className="mx-auto max-w-7xl px-4 pt-14 sm:px-6 sm:pt-24 lg:px-8">
        <div className="flex items-center justify-between gap-6">
          <Link
            href="/legal"
            className="inline-flex min-h-11 items-center text-sm font-semibold text-sky hover:text-white"
          >
            Legal Centre
          </Link>
          <PrintButton />
        </div>
        <h1 className="mt-5 max-w-3xl text-[2.75rem] leading-[1.02] font-extrabold tracking-[-0.035em] text-balance sm:text-7xl lg:text-[5.25rem]">
          {title}
        </h1>
        <p className="mt-6 max-w-xl text-lg leading-8 text-white/80 sm:mt-8 sm:text-xl sm:leading-9">
          {intro}
        </p>

        <dl className="mt-12 flex border-t border-dashed border-white/25 sm:mt-20">
          <Detail label="Effective">
            <time dateTime={effective.iso}>{effective.label}</time>
          </Detail>
          <Detail label="Last updated" divided>
            <time dateTime={updated.iso}>{updated.label}</time>
          </Detail>
          <Detail label="Document" divided className="hidden sm:block">
            {sections} sections
          </Detail>
        </dl>
      </div>
    </div>
  );
}

function Detail({
  label,
  divided,
  className,
  children,
}: {
  label: string;
  divided?: boolean;
  className?: string;
  children: ReactNode;
}) {
  return (
    <div
      className={cn(
        "py-6 pr-5 sm:py-8 sm:pr-14",
        divided && "border-l border-dashed border-white/25 pl-5 sm:pl-14",
        className,
      )}
    >
      <dt className="text-sm text-white/65">{label}</dt>
      <dd className="mt-1 font-heading text-base font-semibold sm:text-lg">{children}</dd>
    </div>
  );
}

/** A globe's meridians with one route crossing them. Purely decorative. */
function RouteDrawing() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 640 640"
      fill="none"
      className="absolute -top-20 -right-56 -z-10 size-[30rem] sm:-top-24 sm:-right-48 sm:size-[44rem] xl:right-4"
    >
      <g stroke="#fff" strokeOpacity="0.1">
        <circle cx="320" cy="320" r="260" />
        <ellipse cx="320" cy="320" rx="190" ry="260" />
        <ellipse cx="320" cy="320" rx="100" ry="260" />
        <path d="M320 60v520M60 320h520M95 190h450M95 450h450" />
      </g>
      {/* Only where it clears the text. */}
      <g className="hidden lg:block">
        <path
          d="M150 432C210 230 390 150 520 222"
          stroke="var(--sky)"
          strokeOpacity="0.3"
          strokeWidth="2"
          strokeDasharray="2 9"
          strokeLinecap="round"
        />
        <path
          d="M150 432C210 230 390 150 520 222"
          pathLength="1"
          stroke="var(--sky)"
          strokeWidth="2.5"
          strokeDasharray="1"
          className="animate-route-draw"
        />
        <circle cx="150" cy="432" r="6" fill="#fff" />
        <circle cx="150" cy="432" r="15" stroke="#fff" strokeOpacity="0.35" />
        <circle cx="520" cy="222" r="6" fill="var(--sky)" />
        <circle cx="520" cy="222" r="15" stroke="var(--sky)" strokeOpacity="0.5" />
      </g>
    </svg>
  );
}
