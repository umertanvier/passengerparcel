import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { io } from "next/cache";
import { PageSkeleton } from "@/components/dashboard/page-skeleton";
import {
  BarList,
  Empty,
  PageHeader,
  Section,
  StatCard,
  TimeBars,
  dateOnly,
  percent,
} from "@/components/admin/ui";
import { getDb } from "@/db";
import {
  DEMAND_PERIODS,
  getDemandAnalytics,
  MIN_VISITORS_FOR_TEXT,
  SEARCH_EVENT_RETENTION_DAYS,
} from "@/server/admin/analytics";
import { requireStaff } from "@/server/admin/guard";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Demand" };

export default function DemandPage(props: PageProps<"/admin/demand">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Demand searchParams={props.searchParams} />
    </Suspense>
  );
}

const monthFormat = new Intl.DateTimeFormat("en-GB", {
  month: "short",
  year: "numeric",
  timeZone: "UTC",
});
const title = (s: string | null) =>
  s ? s.replace(/\b\p{L}/gu, (c) => c.toUpperCase()) : "Anywhere";

async function Demand({
  searchParams,
}: {
  searchParams: PageProps<"/admin/demand">["searchParams"];
}) {
  await requireStaff("/admin/demand", "listing:moderate");
  const raw = Number((await searchParams).days);
  const days = DEMAND_PERIODS.find((d) => d === raw) ?? 30;
  await io();
  const now = new Date();
  const d = await getDemandAnalytics(getDb(), { days, now });

  // Fill empty days so quiet periods show as zero.
  const perDay = new Map(d.perDay.map((p) => [p.day, p]));
  const dayPoints = Array.from({ length: days }, (_, i) => {
    const key = new Date(now.getTime() - (days - 1 - i) * 86_400_000).toISOString().slice(0, 10);
    return { key, label: dateOnly.format(new Date(key)), value: perDay.get(key)?.searches ?? 0 };
  });

  return (
    <div className="space-y-10">
      <PageHeader
        title="Demand"
        description={`What people search for, and where there aren’t enough listings. Counts are anonymous and aggregated; search records are deleted after ${SEARCH_EVENT_RETENTION_DAYS} days.`}
      >
        <nav aria-label="Period" className="flex gap-1 rounded-xl border bg-white p-1">
          {DEMAND_PERIODS.map((p) => (
            <Link
              key={p}
              href={`/admin/demand?days=${p}`}
              aria-current={p === days ? "page" : undefined}
              className={cn(
                "rounded-lg px-3 py-1.5 text-sm",
                p === days ? "bg-navy text-white" : "text-muted-foreground hover:bg-muted",
              )}
            >
              {p} days
            </Link>
          ))}
        </nav>
      </PageHeader>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        <StatCard
          label="Searches"
          value={d.searches}
          hint={`${d.visitors} visitor${d.visitors === 1 ? "" : "s"}`}
        />
        <StatCard
          label="No results"
          value={d.zeroResults}
          hint={`${percent(d.zeroRate)} of searches`}
        />
        <StatCard
          label="Click-through"
          value={percent(d.clickThroughRate)}
          hint="Searches with results where a listing was opened"
        />
        <StatCard label="Saved searches" value={d.savedSearches} hint="Created in this period" />
        <StatCard label="Alert emails" value={d.alertEmails} hint="Listings sent in alerts" />
        <StatCard label="Routes searched" value={d.routes.length} hint="Country pairs (top 25)" />
      </div>

      <Section title="Searches per day">
        <TimeBars label="Searches per day" points={dayPoints} />
      </Section>

      <Section
        title="Demand with too little supply"
        description="Country routes ranked by visitors per live listing. These are the routes to promote to travellers."
      >
        {d.gaps.length === 0 ? (
          <Empty>
            Not enough searches yet. A route appears once at least 2 visitors have searched it.
          </Empty>
        ) : (
          <RouteTable rows={d.gaps} />
        )}
      </Section>

      <Section
        title="Most searched routes"
        description="Either side can be “Anywhere” when only one place was given."
      >
        {d.routes.length === 0 ? (
          <Empty>No searches with a recognised country in this period.</Empty>
        ) : (
          <RouteTable rows={d.routes} />
        )}
      </Section>

      <div className="grid gap-10 lg:grid-cols-2">
        <Section
          title="Searches with no results"
          description={`Exactly what people typed. Only shown once ${MIN_VISITORS_FOR_TEXT}+ different visitors searched it, to protect privacy.`}
        >
          {d.zeroTextRoutes.length === 0 ? (
            <Empty>None yet.</Empty>
          ) : (
            <BarList
              valueLabel="Searches"
              rows={d.zeroTextRoutes.map((r) => ({
                label: `${title(r.originText)} → ${title(r.destinationText)}`,
                value: r.searches,
                note: `${r.visitors} visitor${r.visitors === 1 ? "" : "s"}`,
              }))}
            />
          )}
        </Section>
        <Section title="Popular travel months" description="From the dates people searched for.">
          {d.travelMonths.length === 0 ? (
            <Empty>No searches with dates yet.</Empty>
          ) : (
            <BarList
              valueLabel="Searches"
              rows={d.travelMonths.map((m) => ({
                label: monthFormat.format(new Date(`${m.month}-01T00:00:00Z`)),
                value: m.searches,
              }))}
            />
          )}
        </Section>
      </div>

      <Section
        title="Price filters used"
        description="Searches that set a price limit, by currency and maximum price per kg."
      >
        {d.priceFilters.length === 0 ? (
          <Empty>No price filters used yet.</Empty>
        ) : (
          <BarList
            valueLabel="Searches"
            rows={d.priceFilters.map((p) => ({
              label: `${p.currency} ${p.maxPrice ? `up to ${p.maxPrice}` : "minimum only"}`,
              value: p.searches,
            }))}
          />
        )}
      </Section>
    </div>
  );
}

type RouteRow = Awaited<ReturnType<typeof getDemandAnalytics>>["routes"][number];

function RouteTable({ rows }: { rows: RouteRow[] }) {
  return (
    <div className="overflow-x-auto rounded-2xl border bg-white">
      <table className="w-full text-sm">
        <thead className="border-b text-left text-muted-foreground">
          <tr>
            <th className="p-3 font-medium">Route</th>
            <th className="p-3 text-right font-medium">Searches</th>
            <th className="p-3 text-right font-medium">Visitors</th>
            <th className="p-3 text-right font-medium">No results</th>
            <th className="p-3 text-right font-medium">Live listings</th>
          </tr>
        </thead>
        <tbody className="divide-y">
          {rows.map((r) => (
            <tr key={`${r.originCountry}-${r.destinationCountry}`}>
              <td className="p-3 text-navy">
                {r.originName} → {r.destinationName}
              </td>
              <td className="p-3 text-right tabular-nums">{r.searches}</td>
              <td className="p-3 text-right tabular-nums">{r.visitors}</td>
              <td className="p-3 text-right tabular-nums">{r.zero}</td>
              <td
                className={cn(
                  "p-3 text-right tabular-nums",
                  r.liveListings === 0 && "font-semibold text-red-700",
                )}
              >
                {r.liveListings}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
