"use client";

import { useId, useState } from "react";
import Link from "next/link";
import { ArrowRightIcon, PhoneIcon, TriangleAlertIcon } from "lucide-react";
import { reviewDate } from "@/components/help/review-stamp";
import { describeServices, isStale, isUnified, telHref, type EmergencyService } from "@/lib/help";
import { cn } from "@/lib/utils";

export type DirectoryCountry = {
  code: string;
  name: string;
  numbers: {
    id: string;
    number: string;
    services: EmergencyService[];
    label: string | null;
    notes: string | null;
    sourceName: string;
    sourceUrl: string;
    lastReviewedAt: Date | null;
  }[];
};

const SHORTCUTS = ["PK", "IN", "CA", "US", "GB"];

/**
 * Pick a country, see its emergency numbers. Nothing is chosen to start with,
 * so nobody in a hurry calls another country's number by mistake. Without
 * JavaScript the form opens the country's own page instead.
 */
export function EmergencyDirectory({
  countries,
  now,
}: {
  countries: DirectoryCountry[];
  now: Date;
}) {
  const id = useId();
  const [code, setCode] = useState("");
  const verified = countries.filter((c) => c.numbers.length > 0);
  const others = countries.filter((c) => c.numbers.length === 0);
  const country = countries.find((c) => c.code === code);

  return (
    <div className="mt-10 grid gap-8 lg:grid-cols-[4fr_8fr] lg:gap-16">
      <div>
        <form action="/help/countries" method="get" onSubmit={(e) => e.preventDefault()}>
          <label htmlFor={id} className="text-base font-semibold">
            Which country are you in?
          </label>
          <select
            id={id}
            name="code"
            value={code}
            onChange={(e) => setCode(e.target.value)}
            className="mt-2 h-14 w-full border border-navy/30 bg-white px-4 text-lg font-medium"
          >
            <option value="">Choose a country</option>
            <optgroup label="Verified numbers">
              {verified.map((c) => (
                <option key={c.code} value={c.code}>
                  {c.name}
                </option>
              ))}
            </optgroup>
            <optgroup label="Not verified yet">
              {others.map((c) => (
                <option key={c.code} value={c.code}>
                  {c.name}
                </option>
              ))}
            </optgroup>
          </select>
          <noscript>
            <button type="submit" className="mt-3 h-12 bg-navy px-6 font-semibold text-white">
              Show numbers
            </button>
          </noscript>
        </form>
        <ul className="mt-5 flex flex-wrap gap-2" aria-label="Common choices">
          {SHORTCUTS.flatMap((s) => verified.filter((c) => c.code === s)).map((c) => (
            <li key={c.code}>
              <button
                type="button"
                aria-pressed={c.code === code}
                onClick={() => setCode(c.code)}
                className={cn(
                  "min-h-11 rounded-full border px-4 text-[15px] font-semibold transition-colors",
                  c.code === code
                    ? "border-navy bg-navy text-white"
                    : "border-navy/25 hover:border-navy hover:bg-white",
                )}
              >
                {c.name}
              </button>
            </li>
          ))}
        </ul>
        <p className="mt-6 text-sm leading-6 text-navy/80">
          We’ve checked {verified.length} countries against official sources so far. We show nothing
          for the rest rather than guess.
        </p>
      </div>

      <div aria-live="polite" className="min-h-72">
        {!country ? (
          <div className="flex h-full min-h-72 flex-col justify-end bg-[#e3f1fb] p-8 sm:p-10">
            <PhoneIcon aria-hidden="true" className="size-9 text-sky-ink" />
            <p className="mt-6 max-w-md text-2xl leading-tight font-bold tracking-[-0.03em]">
              Choose a country to see who to call. Save the numbers before you fly.
            </p>
          </div>
        ) : country.numbers.length === 0 ? (
          <div className="border-l-4 border-amber-500 bg-amber-50 p-8 text-amber-950 sm:p-10">
            <TriangleAlertIcon aria-hidden="true" className="size-8" />
            <h3 className="mt-4 text-2xl font-bold tracking-[-0.025em]">
              We haven’t verified numbers for {country.name}
            </h3>
            <p className="mt-3 max-w-xl text-base leading-7">
              Find them on the official website of {country.name}’s government, or in your own
              government’s travel advice. If you’re there now, ask hotel, airport or airline staff.
            </p>
            <a
              href="#official-sources"
              className="mt-4 inline-flex min-h-11 items-center gap-2 font-semibold underline underline-offset-4"
            >
              Official travel advice
              <ArrowRightIcon aria-hidden="true" className="size-4" />
            </a>
          </div>
        ) : (
          <>
            <h3 className="text-3xl leading-none font-extrabold tracking-[-0.04em] sm:text-4xl">
              {country.name}
            </h3>
            <ul className="mt-6">
              {country.numbers.map((n) => (
                <li
                  key={n.id}
                  className="grid gap-x-8 gap-y-3 border-t border-navy/20 py-5 last:border-b sm:grid-cols-[13rem_1fr]"
                >
                  <a
                    href={telHref(n.number)}
                    aria-label={`Call ${n.number}: ${describeServices(n.services)}`}
                    className={cn(
                      "font-heading font-extrabold tracking-[-0.04em] tabular-nums hover:text-sky-ink",
                      n.number.length > 6 ? "text-2xl/[1.6]" : "text-5xl/[1]",
                    )}
                  >
                    {n.number}
                  </a>
                  <div className="min-w-0 text-base leading-7">
                    <p className="text-lg font-bold">
                      {n.services.join() === "other"
                        ? (n.label ?? "Other")
                        : describeServices(n.services)}
                    </p>
                    {isUnified(n.services) && (
                      <p className="text-navy/80">One number for all of these services.</p>
                    )}
                    {n.label && n.services.join() !== "other" && (
                      <p className="text-navy/80">{n.label}</p>
                    )}
                    {n.notes && (
                      <p className="mt-2 bg-amber-50 p-3 text-sm leading-6 text-amber-950">
                        {n.notes}
                      </p>
                    )}
                    <p className="mt-1 text-sm leading-6 text-navy/75">
                      Source:{" "}
                      <a
                        href={n.sourceUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="font-medium underline underline-offset-2"
                      >
                        {n.sourceName}
                        <span className="sr-only"> (opens in a new tab)</span>
                      </a>
                      {n.lastReviewedAt && (
                        <>
                          . Last verified {reviewDate(n.lastReviewedAt)}
                          {isStale(n.lastReviewedAt, now) &&
                            ", so check the source before relying on it"}
                        </>
                      )}
                    </p>
                  </div>
                </li>
              ))}
            </ul>
            <Link
              href={`/help/countries/${country.code.toLowerCase()}`}
              className="mt-4 inline-flex min-h-11 items-center gap-2 font-semibold underline decoration-sky decoration-2 underline-offset-[6px]"
            >
              Open the page for {country.name}
              <ArrowRightIcon aria-hidden="true" className="size-4" />
            </Link>
          </>
        )}
      </div>
    </div>
  );
}
