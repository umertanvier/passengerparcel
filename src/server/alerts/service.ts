import {
  aliasedTable,
  and,
  asc,
  count,
  desc,
  eq,
  inArray,
  isNull,
  lte,
  max,
  ne,
  sql,
} from "drizzle-orm";
import { z } from "zod";
import type { Database } from "@/db/create-db";
import {
  alertMatch,
  city,
  currency,
  listing,
  savedSearch,
  user,
  type SavedFilters,
} from "@/db/schema";
import { addDays, formatMoney } from "@/lib/listing-rules";
import { parcelsHref, parseParcelParams } from "@/lib/parcel-search-params";
import type { ListingKind } from "@/lib/listing-kind";
import { parseSearchParams, searchHref } from "@/lib/search-params";
import { listingMatches } from "@/server/listings/search";
import { parcelRequestMatches } from "@/server/parcels/search";
import type { EmailSender } from "@/server/email/send";
import { alertEmail } from "@/server/email/templates";
import { signUnsubscribe, type UnsubscribeTarget } from "./tokens";

/** Saved searches per account (anti-abuse; plenty for real use). */
export const MAX_SAVED_SEARCHES = 20;
/** Flexible-date option: also match departures this many days either side. */
export const FLEX_DAYS_OPTIONS = [0, 3] as const;
/** Most listings shown in one alert email; the rest are a link away. */
export const MAX_LISTINGS_PER_EMAIL = 10;
/** A daily digest goes out at most once in this window. */
export const DIGEST_INTERVAL_MS = 23 * 60 * 60 * 1000;

type Fail = { ok: false; formError?: string; fieldErrors?: Record<string, string> };
type Ok<T = object> = { ok: true } & T;

// ---------------------------------------------------------------------------
// Filters
// ---------------------------------------------------------------------------

/** Cleans filters the same lenient way the search page does. */
export function normaliseSavedFilters(raw: unknown, kind: ListingKind = "space"): SavedFilters {
  const params = new URLSearchParams();
  if (raw && typeof raw === "object") {
    for (const [k, v] of Object.entries(raw)) {
      if (typeof v === "string" || typeof v === "number") params.set(k, String(v));
    }
  }
  if (kind === "request") {
    // Parcel request searches: route, the day the traveller flies, and the most they can take.
    const { from, to, date, maxKg } = parseParcelParams(params);
    return Object.fromEntries(
      Object.entries({ from, to, date, maxKg }).filter(([, v]) => v !== undefined && v !== ""),
    ) as SavedFilters;
  }
  const parsed: Partial<ReturnType<typeof parseSearchParams>> = parseSearchParams(params);
  delete parsed.sort;
  delete parsed.page;
  const filters = parsed;
  return Object.fromEntries(
    Object.entries(filters).filter(([, v]) => v !== undefined && v !== ""),
  ) as SavedFilters;
}

/** Widens the date or date range by `flexDays` on each side. */
export function withFlexDates(f: SavedFilters, flexDays: number): SavedFilters {
  if (!flexDays) return f;
  if (f.date) {
    const { date, ...rest } = f;
    return { ...rest, after: addDays(date, -flexDays), before: addDays(date, flexDays) };
  }
  return {
    ...f,
    after: f.after ? addDays(f.after, -flexDays) : undefined,
    before: f.before ? addDays(f.before, flexDays) : undefined,
  };
}

/** True once every date the search covers is in the past. */
export function datesHavePassed(f: SavedFilters, flexDays: number, today: string): boolean {
  const last = f.date ?? f.before;
  return Boolean(last && addDays(last, flexDays) < today);
}

/** Where a saved search's results are, on the page for its kind. */
export function savedSearchHref(kind: ListingKind, f: SavedFilters, flexDays = 0) {
  if (kind === "request") {
    return parcelsHref({
      from: f.from,
      to: f.to,
      date: f.date,
      maxKg: f.maxKg,
      sort: "newest",
      page: 1,
    });
  }
  return searchHref({ ...withFlexDates(f, flexDays), sort: "newest", page: 1 });
}

export function defaultSearchName(f: SavedFilters) {
  return `${f.from ?? "Anywhere"} → ${f.to ?? "Anywhere"}`.slice(0, 60);
}

const shortDate = (iso: string) =>
  new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });

/** Plain-language summary, e.g. "From Karachi · To UK · 20 Jan 2027 (±3 days) · 5+ kg". */
export function describeFilters(
  f: SavedFilters,
  flexDays = 0,
  kind: ListingKind = "space",
): string {
  const parts = [`From ${f.from ?? "anywhere"}`, `To ${f.to ?? "anywhere"}`];
  if (kind === "request") {
    parts.unshift("Parcel requests");
    parts.push(f.date ? `Still needed on ${shortDate(f.date)}` : "Any date");
    if (f.maxKg) parts.push(`Up to ${f.maxKg} kg`);
    return parts.join(" · ");
  }
  const flex = flexDays ? ` (±${flexDays} days)` : "";
  if (f.date) parts.push(`${shortDate(f.date)}${flex}`);
  else if (f.after && f.before) parts.push(`${shortDate(f.after)} – ${shortDate(f.before)}${flex}`);
  else if (f.after) parts.push(`From ${shortDate(f.after)}${flex}`);
  else if (f.before) parts.push(`Until ${shortDate(f.before)}${flex}`);
  else parts.push("Any date");
  if (f.minKg) parts.push(`${f.minKg}+ kg`);
  if (f.currency) {
    if (f.minPrice && f.maxPrice) parts.push(`${f.currency} ${f.minPrice}–${f.maxPrice} per kg`);
    else if (f.minPrice) parts.push(`${f.currency} ${f.minPrice}+ per kg`);
    else if (f.maxPrice) parts.push(`Up to ${f.currency} ${f.maxPrice} per kg`);
    else parts.push(`Priced in ${f.currency}`);
  }
  if (f.airline) parts.push(`Airline: ${f.airline}`);
  return parts.join(" · ");
}

// ---------------------------------------------------------------------------
// Managing saved searches
// ---------------------------------------------------------------------------

const inputSchema = z.object({
  kind: z.enum(["space", "request"]).default("space"),
  name: z.string().trim().max(60, "Keep the name under 60 characters.").optional().default(""),
  filters: z.record(z.string(), z.unknown()),
  frequency: z.enum(["instant", "daily"]).default("instant"),
  flexDays: z.coerce
    .number()
    .refine((n) => (FLEX_DAYS_OPTIONS as readonly number[]).includes(n), "Choose 0 or 3 days.")
    .default(0),
});

function prepare(
  raw: unknown,
): Fail | Ok<{ value: z.infer<typeof inputSchema> & { cleaned: SavedFilters } }> {
  const parsed = inputSchema.safeParse(raw);
  if (!parsed.success) {
    const fieldErrors: Record<string, string> = {};
    for (const i of parsed.error.issues) fieldErrors[i.path.join(".") || "form"] ??= i.message;
    return { ok: false, formError: "Please check the highlighted fields.", fieldErrors };
  }
  const cleaned = normaliseSavedFilters(parsed.data.filters, parsed.data.kind);
  if (!cleaned.from && !cleaned.to) {
    return {
      ok: false,
      formError:
        parsed.data.kind === "request"
          ? "Add where you’re flying from or to, so the alert isn’t for every request."
          : "Add where you’re sending from or to, so the alert isn’t for every listing.",
      fieldErrors: { "filters.from": "Add a place", "filters.to": "Add a place" },
    };
  }
  // Flexible dates are for trips; a request's date is already "needed by or later".
  const flexDays = parsed.data.kind === "request" ? 0 : parsed.data.flexDays;
  return { ok: true, value: { ...parsed.data, flexDays, cleaned } };
}

export async function createSavedSearch(
  db: Database,
  userId: string,
  raw: unknown,
): Promise<Fail | Ok<{ id: string }>> {
  const prepared = prepare(raw);
  if (!prepared.ok) return prepared;
  const { cleaned, name, frequency, flexDays, kind } = prepared.value;

  const [{ total }] = await db
    .select({ total: count() })
    .from(savedSearch)
    .where(eq(savedSearch.userId, userId));
  if (total >= MAX_SAVED_SEARCHES) {
    return {
      ok: false,
      formError: `You can have up to ${MAX_SAVED_SEARCHES} saved searches. Delete one to add another.`,
    };
  }
  // Saving the same search twice just returns the existing one.
  const existing = await db
    .select({
      id: savedSearch.id,
      kind: savedSearch.kind,
      filters: savedSearch.filters,
      flexDays: savedSearch.flexDays,
    })
    .from(savedSearch)
    .where(eq(savedSearch.userId, userId));
  const same = existing.find(
    (s) =>
      s.kind === kind &&
      s.flexDays === flexDays &&
      JSON.stringify(sortKeys(s.filters)) === JSON.stringify(sortKeys(cleaned)),
  );
  if (same) return { ok: true, id: same.id };

  const [row] = await db
    .insert(savedSearch)
    .values({
      userId,
      kind,
      name: name || defaultSearchName(cleaned),
      filters: cleaned,
      frequency,
      flexDays,
    })
    .returning({ id: savedSearch.id });
  return { ok: true, id: row.id };
}

function sortKeys(o: object) {
  return Object.fromEntries(Object.entries(o).sort(([a], [b]) => a.localeCompare(b)));
}

export async function updateSavedSearch(
  db: Database,
  userId: string,
  id: string,
  raw: unknown,
): Promise<Fail | Ok> {
  const [current] = await db
    .select({ kind: savedSearch.kind })
    .from(savedSearch)
    .where(and(eq(savedSearch.id, id), eq(savedSearch.userId, userId)));
  if (!current) return { ok: false, formError: "Saved search not found." };
  // A saved search keeps its kind; only its filters, name and timing change.
  const input = raw && typeof raw === "object" ? { ...raw, kind: current.kind } : raw;
  const prepared = prepare(input);
  if (!prepared.ok) return prepared;
  const { cleaned, name, frequency, flexDays } = prepared.value;
  const updated = await db
    .update(savedSearch)
    .set({ name: name || defaultSearchName(cleaned), filters: cleaned, frequency, flexDays })
    .where(and(eq(savedSearch.id, id), eq(savedSearch.userId, userId)))
    .returning({ id: savedSearch.id });
  return updated.length ? { ok: true } : { ok: false, formError: "Saved search not found." };
}

export async function setSavedSearchPaused(
  db: Database,
  userId: string,
  id: string,
  paused: boolean,
): Promise<Fail | Ok> {
  const updated = await db
    .update(savedSearch)
    .set({ alertsPaused: paused })
    .where(and(eq(savedSearch.id, id), eq(savedSearch.userId, userId)))
    .returning({ id: savedSearch.id });
  return updated.length ? { ok: true } : { ok: false, formError: "Saved search not found." };
}

export async function deleteSavedSearch(
  db: Database,
  userId: string,
  id: string,
): Promise<Fail | Ok> {
  const deleted = await db
    .delete(savedSearch)
    .where(and(eq(savedSearch.id, id), eq(savedSearch.userId, userId)))
    .returning({ id: savedSearch.id });
  return deleted.length ? { ok: true } : { ok: false, formError: "Saved search not found." };
}

export async function listSavedSearches(db: Database, userId: string) {
  const rows = await db
    .select({
      search: savedSearch,
      matches: count(alertMatch.id),
      lastMatchAt: max(alertMatch.matchedAt),
    })
    .from(savedSearch)
    .leftJoin(alertMatch, eq(alertMatch.savedSearchId, savedSearch.id))
    .where(eq(savedSearch.userId, userId))
    .groupBy(savedSearch.id)
    .orderBy(desc(savedSearch.createdAt));
  return rows.map((r) => ({ ...r.search, matches: Number(r.matches), lastMatchAt: r.lastMatchAt }));
}

export type SavedSearchRow = Awaited<ReturnType<typeof listSavedSearches>>[number];

/** Applies an unsubscribe link: pauses one saved search, or all of a user's. */
export async function applyUnsubscribe(db: Database, target: UnsubscribeTarget) {
  const where =
    target.kind === "search" ? eq(savedSearch.id, target.id) : eq(savedSearch.userId, target.id);
  if (target.kind === "search" && !/^[0-9a-f-]{36}$/i.test(target.id)) return 0;
  const rows = await db
    .update(savedSearch)
    .set({ alertsPaused: true })
    .where(where)
    .returning({ id: savedSearch.id });
  return rows.length;
}

export async function getUnsubscribeSubject(db: Database, target: UnsubscribeTarget) {
  if (target.kind === "user") return { kind: "user" as const, name: null };
  if (!/^[0-9a-f-]{36}$/i.test(target.id)) return null;
  const [row] = await db
    .select({
      name: savedSearch.name,
      paused: savedSearch.alertsPaused,
      userId: savedSearch.userId,
    })
    .from(savedSearch)
    .where(eq(savedSearch.id, target.id));
  return row ? { kind: "search" as const, ...row } : null;
}

// ---------------------------------------------------------------------------
// Matching
// ---------------------------------------------------------------------------

/**
 * Records which saved searches a newly published listing matches. A search
 * only matches listings published after it was saved (it's for *new*
 * listings), never the searcher's own listing, and never sample data.
 * Duplicate matches are ignored by the unique index.
 */
export async function matchListing(db: Database, listingId: string, now = new Date()) {
  const [l] = await db
    .select({
      id: listing.id,
      publisherId: listing.publisherId,
      kind: listing.kind,
      publishedAt: listing.publishedAt,
      isDemo: listing.isDemo,
      status: listing.status,
      alertsProcessedAt: listing.alertsProcessedAt,
    })
    .from(listing)
    .where(eq(listing.id, listingId));
  if (!l || l.alertsProcessedAt) return { matched: 0 };

  let matched = 0;
  if (!l.isDemo && l.status === "published" && l.publishedAt) {
    const candidates = await db
      .select({ id: savedSearch.id, filters: savedSearch.filters, flexDays: savedSearch.flexDays })
      .from(savedSearch)
      .where(
        and(
          eq(savedSearch.alertsPaused, false),
          // Luggage space searches hear about trips; parcel request searches about requests.
          eq(savedSearch.kind, l.kind),
          ne(savedSearch.userId, l.publisherId),
          lte(savedSearch.createdAt, l.publishedAt),
        ),
      );
    for (const c of candidates) {
      const matches =
        l.kind === "request"
          ? await parcelRequestMatches(db, l.id, c.filters, now)
          : await listingMatches(db, l.id, withFlexDates(c.filters, c.flexDays), now);
      if (matches) {
        const inserted = await db
          .insert(alertMatch)
          .values({ savedSearchId: c.id, listingId: l.id, matchedAt: now })
          .onConflictDoNothing()
          .returning({ id: alertMatch.id });
        matched += inserted.length;
      }
    }
  }
  await db.update(listing).set({ alertsProcessedAt: now }).where(eq(listing.id, l.id));
  return { matched };
}

/** Catches up on any published listings not yet matched (e.g. if an instant run failed). */
export async function matchNewListings(db: Database, now = new Date(), limit = 200) {
  const pending = await db
    .select({ id: listing.id })
    .from(listing)
    .where(and(isNull(listing.alertsProcessedAt), eq(listing.status, "published")))
    .orderBy(asc(listing.publishedAt))
    .limit(limit);
  let matched = 0;
  for (const p of pending) matched += (await matchListing(db, p.id, now)).matched;
  return { listings: pending.length, matched };
}

// ---------------------------------------------------------------------------
// Sending
// ---------------------------------------------------------------------------

const originCity = aliasedTable(city, "origin_city");
const destinationCity = aliasedTable(city, "destination_city");

export type AlertDeps = {
  db: Database;
  send: EmailSender;
  siteUrl: string;
  /** Secret for signing unsubscribe links. */
  secret: string;
};

/**
 * Emails unsent matches: right away for "instant" searches, at most once a day
 * for "daily" ones. One email per saved search, listing every new match.
 * Matches whose listing has ended meanwhile are skipped, not emailed. A failed
 * send leaves the matches unsent, so the next run retries them.
 */
export async function sendPendingAlerts(
  deps: AlertDeps,
  now = new Date(),
  opts: { onlySearchIds?: string[] } = {},
) {
  const { db } = deps;
  const rows = await db
    .select({
      matchId: alertMatch.id,
      searchId: savedSearch.id,
      searchName: savedSearch.name,
      searchKind: savedSearch.kind,
      filters: savedSearch.filters,
      flexDays: savedSearch.flexDays,
      frequency: savedSearch.frequency,
      lastEmailedAt: savedSearch.lastEmailedAt,
      userId: user.id,
      email: user.email,
      emailVerified: user.emailVerified,
      listingId: listing.id,
      slug: listing.slug,
      status: listing.status,
      expiresAt: listing.expiresAt,
      originCity: originCity.name,
      destinationCity: destinationCity.name,
      departureDate: listing.departureDate,
      itemName: listing.itemName,
      neededByDate: listing.neededByDate,
      budgetMinor: listing.budgetMinor,
      capacityKg: listing.capacityKg,
      pricePerKgMinor: listing.pricePerKgMinor,
      currencyCode: listing.currencyCode,
      minorUnits: currency.minorUnits,
    })
    .from(alertMatch)
    .innerJoin(savedSearch, eq(savedSearch.id, alertMatch.savedSearchId))
    .innerJoin(user, eq(user.id, savedSearch.userId))
    .innerJoin(listing, eq(listing.id, alertMatch.listingId))
    .innerJoin(originCity, eq(originCity.id, listing.originCityId))
    .innerJoin(destinationCity, eq(destinationCity.id, listing.destinationCityId))
    .innerJoin(currency, eq(currency.code, listing.currencyCode))
    .where(
      and(
        // A search only ever matches its own kind; this keeps an email to one kind.
        eq(listing.kind, savedSearch.kind),
        isNull(alertMatch.emailedAt),
        isNull(alertMatch.skippedReason),
        eq(savedSearch.alertsPaused, false),
        // Suspended accounts don't get alerts (an expired suspension no longer counts).
        sql`(${user.banned} is not true or (${user.banExpires} is not null and ${user.banExpires} <= ${now.toISOString()}))`,
        opts.onlySearchIds?.length ? inArray(savedSearch.id, opts.onlySearchIds) : undefined,
      ),
    )
    .orderBy(asc(sql`coalesce(${listing.departureDate}, ${listing.neededByDate})`));

  // Drop matches whose listing is no longer live.
  const ended = rows.filter((r) => r.status !== "published" || r.expiresAt <= now);
  if (ended.length) {
    await db
      .update(alertMatch)
      .set({ skippedReason: "listing_no_longer_available" })
      .where(
        inArray(
          alertMatch.id,
          ended.map((r) => r.matchId),
        ),
      );
  }

  const groups = new Map<string, typeof rows>();
  for (const r of rows) {
    if (r.status !== "published" || r.expiresAt <= now || !r.emailVerified) continue;
    if (
      r.frequency === "daily" &&
      r.lastEmailedAt &&
      now.getTime() - r.lastEmailedAt.getTime() < DIGEST_INTERVAL_MS
    ) {
      continue; // digest already sent today
    }
    groups.set(r.searchId, [...(groups.get(r.searchId) ?? []), r]);
  }

  let sent = 0;
  let failed = 0;
  for (const [searchId, matches] of groups) {
    const first = matches[0];
    const kind = first.searchKind;
    const searchUrl = `${deps.siteUrl}${savedSearchHref(kind, first.filters, first.flexDays)}`;
    const message = alertEmail(first.email, {
      kind,
      searchName: first.searchName,
      criteria: describeFilters(first.filters, first.flexDays, kind),
      digest: first.frequency === "daily",
      listings: matches.slice(0, MAX_LISTINGS_PER_EMAIL).map((m) =>
        kind === "request"
          ? {
              title: `${m.itemName ?? "Parcel request"}: ${m.originCity} → ${m.destinationCity}`,
              detail: `Needed by ${shortDate(m.neededByDate ?? "")} · about ${m.capacityKg} kg · ${
                m.budgetMinor !== null
                  ? `${formatMoney(m.budgetMinor, m.currencyCode, m.minorUnits)} budget`
                  : "open to offers"
              }`,
              url: `${deps.siteUrl}/parcels/${m.slug}`,
            }
          : {
              title: `${m.originCity} → ${m.destinationCity}`,
              detail: `${shortDate(m.departureDate ?? "")} · ${m.capacityKg} kg · ${formatMoney(m.pricePerKgMinor ?? 0, m.currencyCode, m.minorUnits)} per kg`,
              url: `${deps.siteUrl}/listings/${m.slug}`,
            },
      ),
      moreCount: Math.max(0, matches.length - MAX_LISTINGS_PER_EMAIL),
      searchUrl,
      manageUrl: `${deps.siteUrl}/dashboard/alerts`,
      unsubscribeUrl: `${deps.siteUrl}/alerts/unsubscribe?token=${signUnsubscribe(deps.secret, { kind: "search", id: searchId })}`,
      unsubscribeAllUrl: `${deps.siteUrl}/alerts/unsubscribe?token=${signUnsubscribe(deps.secret, { kind: "user", id: first.userId })}`,
      oneClickUrl: `${deps.siteUrl}/api/alerts/unsubscribe?token=${signUnsubscribe(deps.secret, { kind: "search", id: searchId })}`,
    });
    try {
      await deps.send(message);
    } catch (err) {
      failed++;
      console.error(`[alerts] email for saved search ${searchId} failed:`, err);
      continue;
    }
    await db
      .update(alertMatch)
      .set({ emailedAt: now })
      .where(
        inArray(
          alertMatch.id,
          matches.map((m) => m.matchId),
        ),
      );
    await db.update(savedSearch).set({ lastEmailedAt: now }).where(eq(savedSearch.id, searchId));
    sent++;
  }
  return { emailsSent: sent, emailsFailed: failed, skipped: ended.length };
}

/** Right after a listing goes live: match it, then send instant alerts for it. */
export async function alertForNewListing(deps: AlertDeps, listingId: string, now = new Date()) {
  await matchListing(deps.db, listingId, now);
  const searchIds = await deps.db
    .select({ id: alertMatch.savedSearchId })
    .from(alertMatch)
    .innerJoin(savedSearch, eq(savedSearch.id, alertMatch.savedSearchId))
    .where(
      and(
        eq(alertMatch.listingId, listingId),
        isNull(alertMatch.emailedAt),
        eq(savedSearch.frequency, "instant"),
      ),
    );
  if (searchIds.length === 0) return { emailsSent: 0, emailsFailed: 0, skipped: 0 };
  return sendPendingAlerts(deps, now, { onlySearchIds: searchIds.map((s) => s.id) });
}

/** The scheduled job: catch up on matching, then send instant alerts and due digests. */
export async function runAlertsJob(deps: AlertDeps, now = new Date()) {
  const matching = await matchNewListings(deps.db, now);
  const sending = await sendPendingAlerts(deps, now);
  return { ...matching, ...sending };
}
