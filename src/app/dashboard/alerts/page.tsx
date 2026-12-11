import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { io } from "next/cache";
import { BellRingIcon } from "lucide-react";
import { AlertCard } from "@/components/alerts/alert-card";
import { PageSkeleton } from "@/components/dashboard/page-skeleton";
import { buttonVariants } from "@/components/ui/button";
import { getDb } from "@/db";
import { searchHref } from "@/lib/search-params";
import { timeAgo } from "@/lib/format";
import { cn } from "@/lib/utils";
import { requireUser } from "@/server/auth";
import {
  datesHavePassed,
  describeFilters,
  listSavedSearches,
  MAX_SAVED_SEARCHES,
  withFlexDates,
} from "@/server/alerts/service";
import { getActiveFeeConfig } from "@/server/payments/fee-config";

export const metadata: Metadata = { title: "Alerts" };

export default function AlertsPage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Alerts />
    </Suspense>
  );
}

async function Alerts() {
  const user = await requireUser("/dashboard/alerts");
  await io(); // "dates have passed" depends on today's date
  const db = getDb();
  const [searches, feeConfig] = await Promise.all([
    listSavedSearches(db, user.id),
    getActiveFeeConfig(db),
  ]);
  // Listings can only be priced in currencies that have fee rules.
  const currencies = Object.keys(feeConfig?.currencyRules ?? {}).sort();
  const now = new Date();
  const today = now.toISOString().slice(0, 10);

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-3xl font-bold text-navy">Saved searches & alerts</h1>
        <p className="mt-1 text-muted-foreground">
          We email you when a new listing matches one of your saved searches. Each listing is sent
          to you once per search.
        </p>
      </div>

      {searches.length === 0 ? (
        <div className="rounded-3xl border border-dashed bg-white p-10 text-center">
          <BellRingIcon className="mx-auto size-8 text-sky" aria-hidden="true" />
          <h2 className="font-display mt-3 text-xl font-semibold text-navy">
            No saved searches yet
          </h2>
          <p className="mx-auto mt-2 max-w-md text-muted-foreground">
            Search for a route, then choose “Save search & get alerts” to hear about new trips
            first.
          </p>
          <Link href="/explore" className={cn(buttonVariants({ size: "lg" }), "mt-6 rounded-xl")}>
            Search listings
          </Link>
        </div>
      ) : (
        <>
          <ul className="space-y-4">
            {searches.map((s) => (
              <AlertCard
                key={`${s.id}-${s.updatedAt.toISOString()}`}
                currencies={currencies}
                alert={{
                  id: s.id,
                  name: s.name,
                  filters: s.filters,
                  flexDays: s.flexDays,
                  frequency: s.frequency,
                  alertsPaused: s.alertsPaused,
                  description: describeFilters(s.filters, s.flexDays),
                  resultsHref: searchHref({
                    ...withFlexDates(s.filters, s.flexDays),
                    sort: "newest",
                    page: 1,
                  }),
                  matches: s.matches,
                  lastMatchLabel: s.lastMatchAt ? timeAgo(new Date(s.lastMatchAt), now) : null,
                  datesPassed: datesHavePassed(s.filters, s.flexDays, today),
                }}
              />
            ))}
          </ul>
          <p className="text-sm text-muted-foreground">
            {searches.length} of {MAX_SAVED_SEARCHES} saved searches used.
          </p>
        </>
      )}
    </div>
  );
}
