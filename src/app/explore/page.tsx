import type { Metadata } from "next";
import Link from "next/link";
import { headers } from "next/headers";
import { io } from "next/cache";
import { after } from "next/server";
import { Suspense, type ReactNode } from "react";
import { BellRingIcon, ChevronLeftIcon, ChevronRightIcon, SearchXIcon } from "lucide-react";
import { RememberSearch } from "@/components/listings/back-to-results";
import { ListingCard } from "@/components/listings/listing-card";
import { getSaveStates } from "@/server/listings/save-state";
import { ExploreFilters } from "@/components/search/explore-filters";
import { SortSelect } from "@/components/search/sort-select";
import { SaveSearch } from "@/components/alerts/save-search";
import { buttonVariants } from "@/components/ui/button";
import { DEV_AUTH_SECRET, env } from "@/env";
import { getDb } from "@/db";
import { addDays } from "@/lib/listing-rules";
import {
  hasRefinements,
  parseSearchParams,
  searchHref,
  type SearchFilters,
} from "@/lib/search-params";
import { cn } from "@/lib/utils";
import { logSearchEvent } from "@/server/listings/analytics";
import {
  getListingCurrencies,
  PAGE_SIZE,
  searchListings,
  type SearchResult,
} from "@/server/listings/search";
import { visitorHash } from "@/server/privacy";

const includeDemo = env.APP_ENV !== "production";

export async function generateMetadata(props: PageProps<"/explore">): Promise<Metadata> {
  const f = parseSearchParams(await props.searchParams);
  const route = [f.from && `from ${f.from}`, f.to && `to ${f.to}`].filter(Boolean).join(" ");
  const filtered =
    searchHref({ ...f, sort: "soonest", page: 1 }) !== "/explore" ||
    f.sort !== "soonest" ||
    f.page > 1;
  return {
    title: route ? `Luggage space ${route}` : "Explore listings",
    description: route
      ? `Travellers offering spare luggage space ${route}. Compare dates, space and price per kg.`
      : "Search travellers' listings by route, departure date and price per kg.",
    alternates: { canonical: "/explore" },
    // Filtered result pages are endless variations: keep only /explore itself in search engines.
    robots: filtered ? { index: false, follow: true } : undefined,
  };
}

export default function ExplorePage({ searchParams }: PageProps<"/explore">) {
  return (
    <>
      <div className="bg-navy">
        <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8 lg:py-10">
          <h1 className="mb-5 text-3xl font-bold text-white">Explore listings</h1>
          <Suspense fallback={<div className="h-40 rounded-2xl bg-white/10" aria-hidden="true" />}>
            <Filters searchParams={searchParams} />
          </Suspense>
        </div>
      </div>
      <div className="mx-auto w-full max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
        <Suspense fallback={<ResultsSkeleton />}>
          <Results searchParams={searchParams} />
        </Suspense>
      </div>
    </>
  );
}

async function Filters({ searchParams }: Pick<PageProps<"/explore">, "searchParams">) {
  const filters = parseSearchParams(await searchParams);
  await io(); // results depend on the current time: render per request
  const currencies = await getListingCurrencies(getDb(), { includeDemo });
  // Re-mount the form when the URL changes so its fields reflect the new search.
  return <ExploreFilters key={searchHref(filters)} filters={filters} currencies={currencies} />;
}

/** Skip analytics for link prefetches and obvious bots. */
function shouldLog(h: Headers) {
  const purpose = `${h.get("purpose") ?? ""} ${h.get("sec-purpose") ?? ""}`;
  if (h.has("next-router-prefetch") || purpose.includes("prefetch")) return false;
  return !/bot|crawl|spider|slurp|preview|monitor/i.test(h.get("user-agent") ?? "");
}

async function Results({ searchParams }: Pick<PageProps<"/explore">, "searchParams">) {
  const filters = parseSearchParams(await searchParams);
  await io(); // results depend on the current time: render per request
  const db = getDb();
  const result = await searchListings(db, filters, { includeDemo });
  const now = new Date();
  const saveState = await getSaveStates(result.listings, searchHref(filters));

  // Log the first page of each search for demand analytics (no personal data).
  let searchId: string | null = null;
  const h = await headers();
  if (filters.page === 1 && shouldLog(h)) {
    const id = crypto.randomUUID();
    searchId = id;
    const sessionHash = visitorHash(env.BETTER_AUTH_SECRET ?? DEV_AUTH_SECRET, h);
    after(() => logSearchEvent(db, { id, filters, resultCount: result.total, sessionHash }));
  }

  const query = searchHref(filters).replace(/^\/explore/, "");

  return (
    <div className="space-y-6">
      <RememberSearch query={query} />
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="font-display text-xl font-semibold text-navy" aria-live="polite">
            {summaryTitle(filters, result.total)}
          </h2>
          {result.total > PAGE_SIZE && (
            <p className="text-sm text-muted-foreground">
              Showing {(result.page - 1) * PAGE_SIZE + 1}–
              {Math.min(result.page * PAGE_SIZE, result.total)} of {result.total}
            </p>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-3">
          {result.total > 0 && (filters.from || filters.to) && (
            <SaveSearch
              key={query}
              filters={savedFilters(filters)}
              defaultName={`${filters.from ?? "Anywhere"} → ${filters.to ?? "Anywhere"}`}
            />
          )}
          {result.total > 1 && <SortSelect filters={filters} />}
        </div>
      </div>

      {result.priceIgnored && (
        <p className="rounded-xl border border-sky/30 bg-sky-mist px-4 py-3 text-sm text-navy">
          Price filters weren’t applied because no currency was chosen. We show prices in the
          traveller’s own currency and don’t convert them.
        </p>
      )}
      {(filters.sort === "price_low" || filters.sort === "price_high") &&
        !filters.currency &&
        result.total > 1 && (
          <p className="text-sm text-muted-foreground">
            Prices are compared within each currency. Choose a currency under “More filters” to
            compare like with like.
          </p>
        )}

      {result.total === 0 ? (
        <EmptyState filters={filters} />
      ) : (
        <>
          <ul className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {result.listings.map((l) => (
              <li key={l.id}>
                <ListingCard
                  listing={l}
                  now={now}
                  href={searchId ? `/listings/${l.slug}?s=${searchId}` : undefined}
                  save={saveState(l.id)}
                />
              </li>
            ))}
          </ul>
          <Pagination filters={filters} result={result} />
        </>
      )}
    </div>
  );
}

function summaryTitle(f: SearchFilters, total: number) {
  const count = total === 1 ? "1 listing" : `${total} listings`;
  const route = [f.from && `from ${f.from}`, f.to && `to ${f.to}`].filter(Boolean).join(" ");
  return route ? `${count} ${route}` : count;
}

function Pagination({ filters, result }: { filters: SearchFilters; result: SearchResult }) {
  if (result.pageCount <= 1) return null;
  const { page, pageCount } = result;
  const linkClass = cn(buttonVariants({ variant: "outline", size: "lg" }), "h-10 rounded-xl px-4");
  return (
    <nav aria-label="Pagination" className="flex items-center justify-center gap-3 pt-4">
      {page > 1 ? (
        <Link href={searchHref(filters, { page: page - 1 })} className={linkClass} rel="prev">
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
        <Link href={searchHref(filters, { page: page + 1 })} className={linkClass} rel="next">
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

/** Suggestions that widen the search, each a real link (spec §5.3). */
function EmptyState({ filters: f }: { filters: SearchFilters }) {
  const base = { ...f, page: 1 };
  const suggestions: { href: string; label: string }[] = [];
  if (f.date) {
    suggestions.push({
      href: searchHref(base, {
        date: undefined,
        after: addDays(f.date, -3),
        before: addDays(f.date, 3),
      }),
      label: "Try 3 days either side",
    });
  }
  if (f.date || f.after || f.before) {
    suggestions.push({
      href: searchHref(base, { date: undefined, after: undefined, before: undefined }),
      label: "Search any date",
    });
  }
  if (hasRefinements({ ...f, date: undefined, after: undefined, before: undefined })) {
    suggestions.push({
      href: searchHref({
        from: f.from,
        to: f.to,
        date: f.date,
        after: f.after,
        before: f.before,
        sort: f.sort,
        page: 1,
      }),
      label: "Remove extra filters",
    });
  }
  if (f.from && f.to) {
    suggestions.push({
      href: searchHref({ from: f.from, sort: f.sort, page: 1 }),
      label: `Anywhere from ${f.from}`,
    });
    suggestions.push({
      href: searchHref({ to: f.to, sort: f.sort, page: 1 }),
      label: `Anything to ${f.to}`,
    });
  }
  if (f.from || f.to || hasRefinements(f)) {
    suggestions.push({ href: "/explore", label: "See all listings" });
  }

  return (
    <div className="flex flex-col items-center rounded-3xl border border-dashed border-input bg-muted/60 px-6 py-14 text-center">
      <div className="mb-5 inline-flex size-14 items-center justify-center rounded-2xl bg-white text-navy shadow-sm">
        <SearchXIcon className="size-6" aria-hidden="true" />
      </div>
      <h2 className="text-xl font-semibold text-navy">No listings match this search</h2>
      <p className="mt-2 max-w-md text-muted-foreground">
        New trips are added all the time. Try widening your search:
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
      {f.from || f.to ? (
        <div className="mt-8 flex w-full flex-col items-center gap-2">
          <p className="inline-flex items-center gap-1.5 text-sm text-muted-foreground">
            <BellRingIcon className="size-4" aria-hidden="true" /> Or let the trips come to you:
          </p>
          <SaveSearch
            key={searchHref(f)}
            filters={savedFilters(f)}
            defaultName={`${f.from ?? "Anywhere"} → ${f.to ?? "Anywhere"}`}
            prominent
          />
        </div>
      ) : null}
    </div>
  );
}

function ResultsSkeleton(): ReactNode {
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

/** The filters worth saving for alerts (no sort or page). */
function savedFilters(f: SearchFilters) {
  const { sort: _sort, page: _page, ...rest } = f;
  void _sort;
  void _page;
  return Object.fromEntries(Object.entries(rest).filter(([, v]) => v !== undefined));
}
