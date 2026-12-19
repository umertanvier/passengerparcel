import type { Metadata } from "next";
import Link from "next/link";
import { io } from "next/cache";
import { Suspense } from "react";
import {
  ChevronLeftIcon,
  ChevronRightIcon,
  LuggageIcon,
  PackagePlusIcon,
  SearchXIcon,
  ShieldCheckIcon,
} from "lucide-react";
import { SaveSearch } from "@/components/alerts/save-search";
import { ParcelCard } from "@/components/parcels/parcel-card";
import { ParcelFiltersForm, ParcelSortSelect } from "@/components/parcels/parcel-filters";
import { buttonVariants } from "@/components/ui/button";
import { brand } from "@/config/brand.config";
import { env } from "@/env";
import { getDb } from "@/db";
import {
  isFilteredParcelSearch,
  parcelsHref,
  parseParcelParams,
  type ParcelFilters,
} from "@/lib/parcel-search-params";
import { pageMetadata } from "@/lib/seo";
import { cn } from "@/lib/utils";
import { getSaveStates } from "@/server/listings/save-state";
import {
  PARCEL_PAGE_SIZE,
  searchParcelRequests,
  type ParcelSearchResult,
} from "@/server/parcels/search";

const includeDemo = env.APP_ENV !== "production";

export async function generateMetadata(props: PageProps<"/parcels">): Promise<Metadata> {
  const f = parseParcelParams(await props.searchParams);
  if (!isFilteredParcelSearch(f)) {
    return pageMetadata({
      title: "Parcel requests: find items to carry on your route",
      description: `Browse parcel requests from people who need something carried between countries. Filter by route, travel date and the space you have, then contact the sender directly on ${brand.name}.`,
      path: "/parcels",
    });
  }
  const route = [f.from && `from ${f.from}`, f.to && `to ${f.to}`].filter(Boolean).join(" ");
  return {
    ...pageMetadata({
      title: route ? `Parcel requests ${route}` : "Parcel request search results",
      description: `Parcel requests${route && ` ${route}`}. Compare items, weights and dates, then contact the sender.`,
    }),
    // Filtered result pages are endless variations: keep only /parcels itself in search engines.
    robots: { index: false, follow: true },
  };
}

export default function ParcelsPage({ searchParams }: PageProps<"/parcels">) {
  return (
    <>
      <div className="bg-navy">
        <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8 lg:py-10">
          <div className="mb-5 flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="text-xs font-semibold tracking-[0.18em] text-amber-300 uppercase">
                For travellers
              </p>
              <h1 className="mt-1 text-3xl font-bold text-white">Parcel requests on your route</h1>
              <p className="mt-2 max-w-2xl text-white/75">
                People who need something carried. Find one that fits your trip and contact the
                sender. Requests are free to post.
              </p>
            </div>
            <Link
              href="/dashboard/parcels/new"
              className="inline-flex items-center gap-2 rounded-full bg-white/10 px-4 py-2 text-sm font-medium text-white ring-1 ring-white/25 transition-colors hover:bg-white/20"
            >
              <PackagePlusIcon className="size-4" aria-hidden="true" /> Post a parcel request
            </Link>
          </div>
          <Suspense fallback={<div className="h-36 rounded-2xl bg-white/10" aria-hidden="true" />}>
            <Filters searchParams={searchParams} />
          </Suspense>
        </div>
      </div>
      <div className="mx-auto w-full max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
        <Suspense fallback={<ResultsSkeleton />}>
          <Results searchParams={searchParams} />
        </Suspense>
        <AboutRequests />
      </div>
    </>
  );
}

async function Filters({ searchParams }: Pick<PageProps<"/parcels">, "searchParams">) {
  const filters = parseParcelParams(await searchParams);
  // Re-mount the form when the URL changes so its fields reflect the new search.
  return <ParcelFiltersForm key={parcelsHref(filters)} filters={filters} />;
}

async function Results({ searchParams }: Pick<PageProps<"/parcels">, "searchParams">) {
  const filters = parseParcelParams(await searchParams);
  await io(); // results depend on the current time: render per request
  const now = new Date();
  const result = await searchParcelRequests(getDb(), filters, { now, includeDemo });
  const saveState = await getSaveStates(result.requests, parcelsHref(filters));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="font-display text-xl font-semibold text-navy" aria-live="polite">
            {summaryTitle(filters, result.total)}
          </h2>
          {result.total > PARCEL_PAGE_SIZE && (
            <p className="text-sm text-muted-foreground">
              Showing {(result.page - 1) * PARCEL_PAGE_SIZE + 1}–
              {Math.min(result.page * PARCEL_PAGE_SIZE, result.total)} of {result.total}
            </p>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-3">
          {(filters.from || filters.to) && (
            <SaveSearch
              key={parcelsHref(filters)}
              kind="request"
              filters={{
                from: filters.from,
                to: filters.to,
                date: filters.date,
                maxKg: filters.maxKg,
              }}
              defaultName={`${filters.from ?? "Anywhere"} → ${filters.to ?? "Anywhere"}`}
            />
          )}
          {result.total > 1 && <ParcelSortSelect filters={filters} />}
        </div>
      </div>

      {result.total === 0 ? (
        <EmptyState filters={filters} />
      ) : (
        <>
          <ul className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {result.requests.map((r) => (
              <li key={r.id} className="route-reveal">
                <ParcelCard request={r} now={now} save={saveState(r.id)} />
              </li>
            ))}
          </ul>
          <Pagination filters={filters} result={result} />
        </>
      )}
    </div>
  );
}

function summaryTitle(f: ParcelFilters, total: number) {
  const count = total === 1 ? "1 parcel request" : `${total} parcel requests`;
  const route = [f.from && `from ${f.from}`, f.to && `to ${f.to}`].filter(Boolean).join(" ");
  return route ? `${count} ${route}` : count;
}

function Pagination({ filters, result }: { filters: ParcelFilters; result: ParcelSearchResult }) {
  if (result.pageCount <= 1) return null;
  const { page, pageCount } = result;
  const linkClass = cn(buttonVariants({ variant: "outline", size: "lg" }), "h-10 rounded-xl px-4");
  return (
    <nav aria-label="Pagination" className="flex items-center justify-center gap-3 pt-4">
      {page > 1 ? (
        <Link href={parcelsHref(filters, { page: page - 1 })} className={linkClass} rel="prev">
          <ChevronLeftIcon aria-hidden="true" /> Previous
        </Link>
      ) : (
        <span className={cn(linkClass, "pointer-events-none opacity-40")} aria-hidden="true">
          <ChevronLeftIcon /> Previous
        </span>
      )}
      <span className="text-sm text-muted-foreground" aria-current="page">
        Page {page} of {pageCount}
      </span>
      {page < pageCount ? (
        <Link href={parcelsHref(filters, { page: page + 1 })} className={linkClass} rel="next">
          Next <ChevronRightIcon aria-hidden="true" />
        </Link>
      ) : (
        <span className={cn(linkClass, "pointer-events-none opacity-40")} aria-hidden="true">
          Next <ChevronRightIcon />
        </span>
      )}
    </nav>
  );
}

/** Ways to widen the search, each a real link. */
function EmptyState({ filters: f }: { filters: ParcelFilters }) {
  const base = { ...f, page: 1 };
  const suggestions: { href: string; label: string }[] = [];
  if (f.date) suggestions.push({ href: parcelsHref(base, { date: undefined }), label: "Any date" });
  if (f.maxKg)
    suggestions.push({ href: parcelsHref(base, { maxKg: undefined }), label: "Any weight" });
  if (f.from && f.to) {
    suggestions.push({
      href: parcelsHref({ from: f.from, sort: f.sort, page: 1 }),
      label: `Anything from ${f.from}`,
    });
    suggestions.push({
      href: parcelsHref({ to: f.to, sort: f.sort, page: 1 }),
      label: `Anything to ${f.to}`,
    });
  }
  const searched = Boolean(f.from || f.to || f.date || f.maxKg);
  if (searched) suggestions.push({ href: "/parcels", label: "See all parcel requests" });

  return (
    <div className="flex flex-col items-center rounded-3xl border border-dashed border-input bg-muted/60 px-6 py-14 text-center">
      <div className="mb-5 inline-flex size-14 items-center justify-center rounded-2xl bg-white text-navy shadow-sm">
        <SearchXIcon className="size-6" aria-hidden="true" />
      </div>
      <h2 className="text-xl font-semibold text-navy">
        {searched ? "No parcel requests match this search" : "No parcel requests right now"}
      </h2>
      <p className="mt-2 max-w-md text-muted-foreground">
        {searched
          ? "Try widening your search, or post your own request so travellers can find you."
          : "New requests appear here as soon as they’re posted. Need something carried? Post a request, free."}
      </p>
      {suggestions.length > 0 && (
        <ul className="mt-5 flex flex-wrap justify-center gap-2">
          {suggestions.map((s) => (
            <li key={s.label}>
              <Link
                href={s.href}
                className="inline-flex rounded-full border bg-white px-4 py-2 text-sm font-medium text-navy transition-colors hover:border-sky hover:bg-sky-mist"
              >
                {s.label}
              </Link>
            </li>
          ))}
        </ul>
      )}
      <div className="mt-6 flex flex-wrap justify-center gap-3">
        <Link
          href="/dashboard/parcels/new"
          className={cn(buttonVariants({ size: "lg" }), "h-11 gap-2 px-5")}
        >
          <PackagePlusIcon className="size-4" aria-hidden="true" /> Post a parcel request
        </Link>
        <Link
          href="/explore"
          className={cn(buttonVariants({ variant: "outline", size: "lg" }), "h-11 gap-2 px-5")}
        >
          <LuggageIcon className="size-4" aria-hidden="true" /> Find luggage space instead
        </Link>
      </div>
    </div>
  );
}

/** Explains the requests above, and is useful on its own when there are none. */
function AboutRequests() {
  const link = "font-medium text-navy underline decoration-sky underline-offset-4";
  return (
    <section aria-labelledby="about-requests" className="mt-16 border-t pt-12">
      <h2 id="about-requests" className="text-2xl font-semibold text-navy">
        How parcel requests work
      </h2>
      <dl className="mt-6 grid gap-x-10 gap-y-6 md:grid-cols-3">
        <div>
          <dt className="font-semibold text-navy">What it is and where it’s going</dt>
          <dd className="mt-1 leading-7 text-muted-foreground">
            Each request says what the sender needs carried, its approximate weight, the route and
            the date it’s needed by.
          </dd>
        </div>
        <div>
          <dt className="font-semibold text-navy">The sender’s declarations</dt>
          <dd className="mt-1 leading-7 text-muted-foreground">
            Senders confirm the contents are described accurately, nothing is prohibited, and
            they’ll hand it over unsealed for you to inspect.
          </dd>
        </div>
        <div>
          <dt className="font-semibold text-navy">You decide</dt>
          <dd className="mt-1 leading-7 text-muted-foreground">
            Contact the sender, check everything yourself, and say no to anything you’re not sure
            about. {brand.name} doesn’t carry goods or handle payment between you.
          </dd>
        </div>
      </dl>
      <p className="mt-8 flex max-w-3xl items-start gap-2 leading-7 text-muted-foreground">
        <ShieldCheckIcon className="mt-1.5 size-4 shrink-0 text-emerald-600" aria-hidden="true" />
        <span>
          Before you agree to carry anything, read our{" "}
          <Link href="/safety" className={link}>
            safety guidelines
          </Link>{" "}
          and{" "}
          <Link href="/help/carrying-items-for-others" className={link}>
            carrying items for others
          </Link>
          . Your airline’s baggage allowance and customs rules always apply.
        </span>
      </p>
    </section>
  );
}

function ResultsSkeleton() {
  return (
    <div className="animate-pulse space-y-6" aria-busy="true" aria-label="Loading results">
      <div className="h-7 w-56 rounded-lg bg-muted" />
      <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {Array.from({ length: 6 }, (_, i) => (
          <div key={i} className="h-56 rounded-2xl bg-muted" />
        ))}
      </div>
    </div>
  );
}
