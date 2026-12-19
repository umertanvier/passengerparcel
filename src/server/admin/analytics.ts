import { and, count, countDistinct, desc, eq, gte, lt, sql } from "drizzle-orm";
import type { Database } from "@/db/create-db";
import {
  alertMatch,
  contactRevealEvent,
  country,
  currency,
  listing,
  payment,
  report,
  savedSearch,
  searchClick,
  searchEvent,
  user,
} from "@/db/schema";
import { convertMinor } from "@/lib/currency";
import { getExchangeRate } from "@/server/payments/pricing-settings";
import { formatMoney, type ListingStatus } from "@/lib/listing-rules";
import { publisherNotSuspended } from "@/server/listings/search";

/**
 * Admin metrics (spec §8). Everything here is counted from real rows; sample
 * listings are always left out, and nothing is estimated or filled in.
 */

const DAY = 86_400_000;

/** Search events and contact reveals are kept this long, then deleted (privacy). */
export const SEARCH_EVENT_RETENTION_DAYS = 400;
export const CONTACT_REVEAL_RETENTION_DAYS = 90;
/** Free-text search terms are only shown once this many different visitors searched them. */
export const MIN_VISITORS_FOR_TEXT = 2;

export type MoneyTotal = {
  currencyCode: string;
  amountMinor: number;
  formatted: string;
  count: number;
};

async function minorUnitsMap(db: Database) {
  const rows = await db
    .select({ code: currency.code, minorUnits: currency.minorUnits })
    .from(currency);
  return new Map(rows.map((r) => [r.code.trim(), r.minorUnits]));
}

function money(
  units: Map<string, number>,
  currencyCode: string,
  amountMinor: number,
  n: number,
): MoneyTotal {
  return {
    currencyCode,
    amountMinor,
    formatted: formatMoney(amountMinor, currencyCode, units.get(currencyCode) ?? 2),
    count: n,
  };
}

// ---------------------------------------------------------------------------
// Overview
// ---------------------------------------------------------------------------

export async function getAdminOverview(db: Database, now = new Date()) {
  const since30 = new Date(now.getTime() - 30 * DAY);
  const since12w = new Date(now.getTime() - 84 * DAY);
  // Luggage space listings only, as before parcel requests existed.
  const notDemo = and(eq(listing.isDemo, false), eq(listing.kind, "space"));

  const [
    [users],
    [newUsers],
    [suspended],
    byStatus,
    [active],
    activeByCountry,
    createdByWeek,
    [openReports],
    revenueRows,
    [queue],
  ] = await Promise.all([
    db.select({ n: count() }).from(user),
    db.select({ n: count() }).from(user).where(gte(user.createdAt, since30)),
    db
      .select({ n: count() })
      .from(user)
      .where(
        sql`${user.banned} = true and (${user.banExpires} is null or ${user.banExpires} > ${now.toISOString()})`,
      ),
    db
      .select({ status: listing.status, n: count() })
      .from(listing)
      .where(notDemo)
      .groupBy(listing.status),
    db
      .select({ n: count() })
      .from(listing)
      .where(
        and(
          notDemo,
          eq(listing.status, "published"),
          sql`${listing.expiresAt} > ${now.toISOString()}`,
          publisherNotSuspended(now),
        ),
      ),
    db
      .select({ code: listing.originCountry, name: country.name, n: count() })
      .from(listing)
      .innerJoin(country, eq(country.code, listing.originCountry))
      .where(
        and(
          notDemo,
          eq(listing.status, "published"),
          sql`${listing.expiresAt} > ${now.toISOString()}`,
          publisherNotSuspended(now),
        ),
      )
      .groupBy(listing.originCountry, country.name)
      .orderBy(desc(count()))
      .limit(10),
    db
      .select({
        week: sql<string>`to_char(date_trunc('week', ${listing.createdAt}), 'YYYY-MM-DD')`,
        n: count(),
      })
      .from(listing)
      .where(and(notDemo, gte(listing.createdAt, since12w)))
      .groupBy(sql`1`)
      .orderBy(sql`1`),
    db.select({ n: count() }).from(report).where(eq(report.status, "open")),
    db
      .select({
        currencyCode: payment.currencyCode,
        all: sql<number>`coalesce(sum(${payment.amountMinor}) filter (where ${payment.status} = 'succeeded'), 0)::bigint`,
        allCount: sql<number>`count(*) filter (where ${payment.status} = 'succeeded')::int`,
        last30: sql<number>`coalesce(sum(${payment.amountMinor}) filter (where ${payment.status} = 'succeeded' and ${payment.paidAt} >= ${since30.toISOString()}), 0)::bigint`,
        last30Count: sql<number>`count(*) filter (where ${payment.status} = 'succeeded' and ${payment.paidAt} >= ${since30.toISOString()})::int`,
      })
      .from(payment)
      .groupBy(payment.currencyCode),
    db
      .select({ n: count() })
      .from(listing)
      .where(and(notDemo, eq(listing.status, "pending_moderation"))),
  ]);

  const units = await minorUnitsMap(db);
  const statusCounts = Object.fromEntries(byStatus.map((r) => [r.status, r.n])) as Partial<
    Record<ListingStatus, number>
  >;
  const revenue = revenueRows
    .filter((r) => Number(r.allCount) > 0)
    .map((r) => ({
      total: money(units, r.currencyCode, Number(r.all), Number(r.allCount)),
      last30: money(units, r.currencyCode, Number(r.last30), Number(r.last30Count)),
    }))
    .sort((a, b) => b.total.count - a.total.count);

  return {
    users: users.n,
    newUsers30: newUsers.n,
    suspendedUsers: suspended.n,
    activeListings: active.n,
    statusCounts,
    activeByCountry,
    createdByWeek: fillWeeks(createdByWeek, since12w, now),
    openReports: openReports.n,
    reviewQueue: queue.n,
    revenue,
  };
}

/** Adds empty weeks so a chart shows gaps honestly instead of skipping them. */
function fillWeeks(rows: { week: string; n: number }[], from: Date, to: Date) {
  const byWeek = new Map(rows.map((r) => [r.week, r.n]));
  const out: { week: string; n: number }[] = [];
  const d = new Date(Date.UTC(from.getUTCFullYear(), from.getUTCMonth(), from.getUTCDate()));
  d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7)); // back to Monday
  while (d <= to) {
    const key = d.toISOString().slice(0, 10);
    out.push({ week: key, n: byWeek.get(key) ?? 0 });
    d.setUTCDate(d.getUTCDate() + 7);
  }
  return out;
}

// ---------------------------------------------------------------------------
// Demand analytics
// ---------------------------------------------------------------------------

export const DEMAND_PERIODS = [7, 30, 90] as const;

export async function getDemandAnalytics(db: Database, opts: { days: number; now?: Date }) {
  const now = opts.now ?? new Date();
  const since = new Date(now.getTime() - opts.days * DAY);
  const inPeriod = gte(searchEvent.createdAt, since);

  const [
    [totals],
    [clicked],
    [saved],
    [alertsSent],
    routeRows,
    zeroTextRows,
    periodRows,
    priceRows,
    perDay,
    supplyRows,
  ] = await Promise.all([
    db
      .select({
        searches: count(),
        visitors: countDistinct(searchEvent.sessionHash),
        zero: sql<number>`count(*) filter (where ${searchEvent.resultCount} = 0)::int`,
        withResults: sql<number>`count(*) filter (where ${searchEvent.resultCount} > 0)::int`,
      })
      .from(searchEvent)
      .where(inPeriod),
    db
      .select({ n: countDistinct(searchClick.searchEventId) })
      .from(searchClick)
      .innerJoin(searchEvent, eq(searchEvent.id, searchClick.searchEventId))
      .where(inPeriod),
    db.select({ n: count() }).from(savedSearch).where(gte(savedSearch.createdAt, since)),
    db.select({ n: count() }).from(alertMatch).where(gte(alertMatch.emailedAt, since)),
    // Searches by country route (either side may be "any").
    db
      .select({
        originCountry: searchEvent.originCountry,
        destinationCountry: searchEvent.destinationCountry,
        searches: count(),
        visitors: countDistinct(searchEvent.sessionHash),
        zero: sql<number>`count(*) filter (where ${searchEvent.resultCount} = 0)::int`,
      })
      .from(searchEvent)
      .where(
        and(
          inPeriod,
          sql`(${searchEvent.originCountry} is not null or ${searchEvent.destinationCountry} is not null)`,
        ),
      )
      .groupBy(searchEvent.originCountry, searchEvent.destinationCountry)
      .orderBy(desc(count()))
      .limit(25),
    // Free-text routes that found nothing (only when several visitors searched them).
    db
      .select({
        originText: searchEvent.originText,
        destinationText: searchEvent.destinationText,
        searches: count(),
        visitors: countDistinct(searchEvent.sessionHash),
      })
      .from(searchEvent)
      .where(and(inPeriod, eq(searchEvent.resultCount, 0)))
      .groupBy(searchEvent.originText, searchEvent.destinationText)
      .having(sql`count(distinct ${searchEvent.sessionHash}) >= ${MIN_VISITORS_FOR_TEXT}`)
      .orderBy(desc(count()))
      .limit(20),
    // Travel month people searched for (exact date or start of range).
    db
      .select({
        month: sql<string>`substr(coalesce(${searchEvent.filters}->>'date', ${searchEvent.filters}->>'after', ${searchEvent.filters}->>'before'), 1, 7)`,
        searches: count(),
      })
      .from(searchEvent)
      .where(
        and(
          inPeriod,
          sql`coalesce(${searchEvent.filters}->>'date', ${searchEvent.filters}->>'after', ${searchEvent.filters}->>'before') is not null`,
        ),
      )
      .groupBy(sql`1`)
      .orderBy(sql`1`)
      .limit(24),
    // Price filters: currency and maximum price per kg.
    db
      .select({
        currency: sql<string>`${searchEvent.filters}->>'currency'`,
        maxPrice: sql<string | null>`${searchEvent.filters}->>'maxPrice'`,
        searches: count(),
      })
      .from(searchEvent)
      .where(
        and(
          inPeriod,
          sql`${searchEvent.filters}->>'currency' is not null`,
          sql`(${searchEvent.filters}->>'maxPrice' is not null or ${searchEvent.filters}->>'minPrice' is not null)`,
        ),
      )
      .groupBy(sql`1`, sql`2`)
      .orderBy(desc(count()))
      .limit(15),
    db
      .select({
        day: sql<string>`to_char(date_trunc('day', ${searchEvent.createdAt}), 'YYYY-MM-DD')`,
        searches: count(),
        zero: sql<number>`count(*) filter (where ${searchEvent.resultCount} = 0)::int`,
      })
      .from(searchEvent)
      .where(inPeriod)
      .groupBy(sql`1`)
      .orderBy(sql`1`),
    // Current live supply by country route, to compare with demand.
    db
      .select({
        originCountry: listing.originCountry,
        destinationCountry: listing.destinationCountry,
        n: count(),
      })
      .from(listing)
      .where(
        and(
          eq(listing.isDemo, false),
          eq(listing.kind, "space"),
          eq(listing.status, "published"),
          sql`${listing.expiresAt} > ${now.toISOString()}`,
          publisherNotSuspended(now),
        ),
      )
      .groupBy(listing.originCountry, listing.destinationCountry),
  ]);

  const names = new Map(
    (await db.select({ code: country.code, name: country.name }).from(country)).map((c) => [
      c.code,
      c.name,
    ]),
  );
  const supplyFor = (o: string | null, d: string | null) =>
    supplyRows
      .filter((s) => (!o || s.originCountry === o) && (!d || s.destinationCountry === d))
      .reduce((sum, s) => sum + s.n, 0);

  const routes = routeRows.map((r) => {
    const supply = supplyFor(r.originCountry, r.destinationCountry);
    return {
      ...r,
      originName: r.originCountry ? (names.get(r.originCountry) ?? r.originCountry) : "Anywhere",
      destinationName: r.destinationCountry
        ? (names.get(r.destinationCountry) ?? r.destinationCountry)
        : "Anywhere",
      liveListings: supply,
      /** Visitors per live listing. Infinity = demand with no supply. */
      demandPerListing: supply === 0 ? Number.POSITIVE_INFINITY : r.visitors / supply,
    };
  });
  // High demand, low supply: most visitors per live listing, at least 2 visitors.
  const gaps = routes
    .filter((r) => r.visitors >= 2 && r.originCountry && r.destinationCountry)
    .sort((a, b) => b.demandPerListing - a.demandPerListing || b.visitors - a.visitors)
    .slice(0, 10);

  return {
    days: opts.days,
    searches: totals.searches,
    visitors: totals.visitors,
    zeroResults: totals.zero,
    zeroRate: totals.searches ? totals.zero / totals.searches : null,
    clickThroughRate: totals.withResults ? clicked.n / totals.withResults : null,
    savedSearches: saved.n,
    alertEmails: alertsSent.n,
    routes,
    gaps,
    zeroTextRoutes: zeroTextRows,
    travelMonths: periodRows.filter((p) => /^\d{4}-\d{2}$/.test(p.month)),
    priceFilters: priceRows,
    perDay,
  };
}

// ---------------------------------------------------------------------------
// Revenue
// ---------------------------------------------------------------------------

export async function getRevenueReport(db: Database, opts: { days: number; now?: Date }) {
  const now = opts.now ?? new Date();
  const since = new Date(now.getTime() - opts.days * DAY);
  const [byCurrency, recent, needsReview] = await Promise.all([
    db
      .select({
        currencyCode: payment.currencyCode,
        gross: sql<number>`coalesce(sum(${payment.amountMinor}) filter (where ${payment.status} in ('succeeded','refunded')), 0)::bigint`,
        paid: sql<number>`count(*) filter (where ${payment.status} in ('succeeded','refunded'))::int`,
        refunded: sql<number>`coalesce(sum(${payment.amountMinor}) filter (where ${payment.status} = 'refunded'), 0)::bigint`,
        refunds: sql<number>`count(*) filter (where ${payment.status} = 'refunded')::int`,
        failed: sql<number>`count(*) filter (where ${payment.status} = 'failed')::int`,
      })
      .from(payment)
      .where(gte(payment.createdAt, since))
      .groupBy(payment.currencyCode),
    db
      .select({
        id: payment.id,
        status: payment.status,
        amountMinor: payment.amountMinor,
        currencyCode: payment.currencyCode,
        description: payment.description,
        provider: payment.provider,
        email: user.email,
        listingId: payment.listingId,
        reviewNote: payment.reviewNote,
        paidAt: payment.paidAt,
        refundedAt: payment.refundedAt,
        createdAt: payment.createdAt,
      })
      .from(payment)
      .leftJoin(user, eq(user.id, payment.userId))
      .where(gte(payment.createdAt, since))
      .orderBy(desc(payment.createdAt))
      .limit(50),
    db
      .select({
        id: payment.id,
        description: payment.description,
        reviewNote: payment.reviewNote,
        createdAt: payment.createdAt,
      })
      .from(payment)
      .where(sql`${payment.reviewNote} is not null`)
      .orderBy(desc(payment.createdAt))
      .limit(50),
  ]);
  const [units, rate] = await Promise.all([minorUnitsMap(db), getExchangeRate(db)]);
  // One rough figure across both currencies. Each currency's own total stays exact.
  const net = new Map(
    byCurrency.map((r) => [r.currencyCode, Number(r.gross) - Number(r.refunded)]),
  );
  const cad = net.get("CAD") ?? 0;
  const approxTotal =
    cad > 0 && net.has("USD")
      ? {
          formatted: formatMoney(
            (net.get("USD") ?? 0) + convertMinor(cad, "CAD", "USD", rate),
            "USD",
            2,
          ),
          rate,
        }
      : null;
  return {
    days: opts.days,
    approxTotal,
    byCurrency: byCurrency
      .filter((r) => Number(r.paid) > 0 || Number(r.failed) > 0)
      .map((r) => ({
        currencyCode: r.currencyCode,
        gross: money(units, r.currencyCode, Number(r.gross), Number(r.paid)),
        refunded: money(units, r.currencyCode, Number(r.refunded), Number(r.refunds)),
        net: money(
          units,
          r.currencyCode,
          Number(r.gross) - Number(r.refunded),
          Number(r.paid) - Number(r.refunds),
        ),
        failed: Number(r.failed),
      })),
    recent: recent.map((p) => ({
      ...p,
      amount: formatMoney(p.amountMinor, p.currencyCode, units.get(p.currencyCode) ?? 2),
    })),
    needsReview,
  };
}

// ---------------------------------------------------------------------------
// Retention
// ---------------------------------------------------------------------------

/** Deletes analytics rows past their retention period. Run by the daily expiry job. */
export async function pruneAnalytics(db: Database, now = new Date()) {
  const searchCutoff = new Date(now.getTime() - SEARCH_EVENT_RETENTION_DAYS * DAY);
  const revealCutoff = new Date(now.getTime() - CONTACT_REVEAL_RETENTION_DAYS * DAY);
  const searches = await db
    .delete(searchEvent)
    .where(lt(searchEvent.createdAt, searchCutoff))
    .returning({ id: searchEvent.id });
  const reveals = await db
    .delete(contactRevealEvent)
    .where(lt(contactRevealEvent.createdAt, revealCutoff))
    .returning({ id: contactRevealEvent.id });
  return { searchEvents: searches.length, contactReveals: reveals.length };
}
