import {
  aliasedTable,
  and,
  asc,
  count,
  desc,
  eq,
  gt,
  gte,
  ilike,
  inArray,
  lte,
  or,
  sql,
  type SQL,
} from "drizzle-orm";
import { asSpace, type ListingKind } from "@/lib/listing-kind";
import type { Database } from "@/db/create-db";
import { city, country, currency, listing, listingContact, savedListing, user } from "@/db/schema";
import {
  CONTACT_METHODS,
  toMinorUnits,
  type ContactMethod,
  type ListingStatus,
} from "@/lib/listing-rules";
import { priceFilterActive, type SearchFilters } from "@/lib/search-params";

export const PAGE_SIZE = 12;

const originCity = aliasedTable(city, "origin_city");
const destinationCity = aliasedTable(city, "destination_city");
const originCountry = aliasedTable(country, "origin_country_t");
const destinationCountry = aliasedTable(country, "destination_country_t");

/** Everyday names that don't match the ISO country name. */
const COUNTRY_ALIASES: Record<string, string> = {
  uk: "GB",
  "u.k.": "GB",
  britain: "GB",
  "great britain": "GB",
  england: "GB",
  scotland: "GB",
  wales: "GB",
  "northern ireland": "GB",
  usa: "US",
  "u.s.a.": "US",
  "u.s.": "US",
  america: "US",
  "united states of america": "US",
  uae: "AE",
  emirates: "AE",
  holland: "NL",
  "south korea": "KR",
  korea: "KR",
  russia: "RU",
  "ivory coast": "CI",
};

export function toAscii(value: string) {
  return value.normalize("NFKD").replace(/[̀-ͯ]/g, "");
}

function escapeLike(value: string) {
  return value.replace(/[\\%_]/g, (c) => `\\${c}`);
}

/** Short terms match the start of a name; longer ones can match anywhere ("york" → "New York"). */
function pattern(term: string) {
  const escaped = escapeLike(term);
  return term.length >= 3 ? `%${escaped}%` : `${escaped}%`;
}

type CityTable = typeof originCity;
type CountryTable = typeof originCountry;

function cityMatches(cityT: CityTable, term: string) {
  return or(ilike(cityT.asciiName, pattern(toAscii(term))), ilike(cityT.name, pattern(term)))!;
}

function countryMatches(countryT: CountryTable, term: string) {
  const conditions: SQL[] = [ilike(countryT.name, pattern(term))];
  const alias = COUNTRY_ALIASES[term.toLowerCase()];
  if (alias) conditions.push(eq(countryT.code, alias));
  if (/^[a-z]{2}$/i.test(term)) conditions.push(eq(countryT.code, term.toUpperCase()));
  return or(...conditions)!;
}

/**
 * "Karachi" matches a city or a country; "Karachi, Pakistan" requires both.
 * Exported for tests.
 */
export function placeCondition(text: string, cityT: CityTable, countryT: CountryTable) {
  const parts = text
    .split(",")
    .map((p) => p.trim())
    .filter(Boolean);
  if (parts.length === 0) return undefined;
  if (parts.length === 1)
    return or(cityMatches(cityT, parts[0]), countryMatches(countryT, parts[0]));
  return and(cityMatches(cityT, parts[0]), countryMatches(countryT, parts[parts.length - 1]));
}

/** Excludes listings whose publisher is suspended (an expired suspension no longer counts). */
export function publisherNotSuspended(now: Date) {
  return sql`not exists (select 1 from "user" su where su.id = "listing"."publisher_id" and su.banned = true and (su.ban_expires is null or su.ban_expires > ${now.toISOString()}))`;
}

/**
 * Listings anyone can see: live, not past their departure, and no sample data
 * in production. Luggage space unless another kind is asked for.
 */
export function publicConditions(
  now: Date,
  includeDemo: boolean,
  kind: ListingKind | "any" = "space",
) {
  const conditions = [
    ...(kind === "any" ? [] : [eq(listing.kind, kind)]),
    eq(listing.status, "published"),
    gt(listing.expiresAt, now),
    publisherNotSuspended(now),
  ];
  if (!includeDemo) conditions.push(eq(listing.isDemo, false));
  return conditions;
}

const cardColumns = {
  id: listing.id,
  slug: listing.slug,
  status: listing.status,
  originCity: originCity.name,
  originCountryCode: listing.originCountry,
  originCountry: originCountry.name,
  destinationCity: destinationCity.name,
  destinationCountryCode: listing.destinationCountry,
  destinationCountry: destinationCountry.name,
  departureDate: listing.departureDate,
  departureTime: listing.departureTime,
  arrivalDate: listing.arrivalDate,
  enquiryDeadline: listing.enquiryDeadline,
  capacityKg: listing.capacityKg,
  pricePerKgMinor: listing.pricePerKgMinor,
  currencyCode: listing.currencyCode,
  minorUnits: currency.minorUnits,
  airlineName: listing.airlineName,
  publishedAt: listing.publishedAt,
  expiresAt: listing.expiresAt,
  isDemo: listing.isDemo,
  publisherId: listing.publisherId,
  publisherName: user.name,
};

function baseQuery(db: Database) {
  return db
    .select(cardColumns)
    .from(listing)
    .innerJoin(originCity, eq(originCity.id, listing.originCityId))
    .innerJoin(destinationCity, eq(destinationCity.id, listing.destinationCityId))
    .innerJoin(originCountry, eq(originCountry.code, listing.originCountry))
    .innerJoin(destinationCountry, eq(destinationCountry.code, listing.destinationCountry))
    .innerJoin(currency, eq(currency.code, listing.currencyCode))
    .innerJoin(user, eq(user.id, listing.publisherId));
}

type RawCardRow = Awaited<ReturnType<ReturnType<typeof baseQuery>["execute"]>>[number];
type CardRow = ReturnType<typeof asSpace<RawCardRow>>;
export type ListingCard = CardRow & {
  contactMethods: ContactMethod[];
};

/** Adds each listing's selected contact methods (never the values). */
async function withContactMethods(db: Database, raw: RawCardRow[]): Promise<ListingCard[]> {
  if (raw.length === 0) return [];
  const rows = raw.map((r) => asSpace(r));
  const contacts = await db
    .select({
      listingId: listingContact.listingId,
      method: listingContact.method,
    })
    .from(listingContact)
    .where(
      inArray(
        listingContact.listingId,
        rows.map((r) => r.id),
      ),
    );
  return rows.map((r) => ({
    ...r,
    contactMethods: CONTACT_METHODS.filter((m) =>
      contacts.some((c) => c.listingId === r.id && c.method === m),
    ),
  }));
}

function orderBy(sort: SearchFilters["sort"]) {
  switch (sort) {
    case "latest":
      return [desc(listing.departureDate), desc(listing.publishedAt), asc(listing.id)];
    // We don't convert currencies, so prices are compared within each currency.
    case "price_low":
      return [
        asc(listing.currencyCode),
        asc(listing.pricePerKgMinor),
        asc(listing.departureDate),
        asc(listing.id),
      ];
    case "price_high":
      return [
        asc(listing.currencyCode),
        desc(listing.pricePerKgMinor),
        asc(listing.departureDate),
        asc(listing.id),
      ];
    case "newest":
      return [desc(listing.publishedAt), asc(listing.id)];
    case "capacity":
      return [desc(listing.capacityKg), asc(listing.departureDate), asc(listing.id)];
    default:
      return [asc(listing.departureDate), desc(listing.publishedAt), asc(listing.id)];
  }
}

/**
 * SQL conditions for the user's filters (not the visibility rules). Shared by
 * search and saved-search alerts, so an alert matches exactly what the same
 * search would show. Needs the joins from `baseQuery`/`listingMatches`.
 */
export async function filterConditions(
  db: Database,
  filters: Omit<SearchFilters, "sort" | "page">,
): Promise<SQL[]> {
  const conditions: (SQL | undefined)[] = [];

  if (filters.from) conditions.push(placeCondition(filters.from, originCity, originCountry));
  if (filters.to) conditions.push(placeCondition(filters.to, destinationCity, destinationCountry));

  if (filters.date) conditions.push(eq(listing.departureDate, filters.date));
  if (filters.after) conditions.push(gte(listing.departureDate, filters.after));
  if (filters.before) conditions.push(lte(listing.departureDate, filters.before));
  if (filters.minKg) conditions.push(gte(listing.capacityKg, filters.minKg));
  if (filters.airline) {
    conditions.push(ilike(listing.airlineName, `%${escapeLike(filters.airline)}%`));
  }
  if (filters.currency) conditions.push(eq(listing.currencyCode, filters.currency));

  if (priceFilterActive(filters)) {
    const [cur] = await db
      .select({ minorUnits: currency.minorUnits })
      .from(currency)
      .where(eq(currency.code, filters.currency!));
    if (cur) {
      // Round the bounds to the currency's precision (e.g. JPY has no decimals).
      const bound = (v: string) => toMinorUnits(Number(v).toFixed(cur.minorUnits), cur.minorUnits);
      const min = filters.minPrice ? bound(filters.minPrice) : null;
      const max = filters.maxPrice ? bound(filters.maxPrice) : null;
      if (min !== null) conditions.push(gte(listing.pricePerKgMinor, min));
      if (max !== null) conditions.push(lte(listing.pricePerKgMinor, max));
    }
  }

  return conditions.filter((c): c is SQL => Boolean(c));
}

/** Does this live listing match the filters? Used by saved-search alerts. */
export async function listingMatches(
  db: Database,
  listingId: string,
  filters: Omit<SearchFilters, "sort" | "page">,
  now: Date,
): Promise<boolean> {
  const [row] = await db
    .select({ id: listing.id })
    .from(listing)
    .innerJoin(originCity, eq(originCity.id, listing.originCityId))
    .innerJoin(destinationCity, eq(destinationCity.id, listing.destinationCityId))
    .innerJoin(originCountry, eq(originCountry.code, listing.originCountry))
    .innerJoin(destinationCountry, eq(destinationCountry.code, listing.destinationCountry))
    .where(
      and(
        eq(listing.id, listingId),
        ...publicConditions(now, false),
        ...(await filterConditions(db, filters)),
      ),
    )
    .limit(1);
  return Boolean(row);
}

export type SearchResult = {
  listings: ListingCard[];
  total: number;
  page: number;
  pageCount: number;
  /** Set when a price filter was given without a currency, so it was ignored. */
  priceIgnored: boolean;
};

export async function searchListings(
  db: Database,
  filters: SearchFilters,
  { now = new Date(), includeDemo }: { now?: Date; includeDemo: boolean },
): Promise<SearchResult> {
  const conditions = [
    ...publicConditions(now, includeDemo),
    ...(await filterConditions(db, filters)),
  ];
  const where = and(...conditions);

  const [{ total }] = await db
    .select({ total: count() })
    .from(listing)
    .innerJoin(originCity, eq(originCity.id, listing.originCityId))
    .innerJoin(destinationCity, eq(destinationCity.id, listing.destinationCityId))
    .innerJoin(originCountry, eq(originCountry.code, listing.originCountry))
    .innerJoin(destinationCountry, eq(destinationCountry.code, listing.destinationCountry))
    .where(where);

  const pageCount = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const page = Math.min(filters.page, pageCount);
  const rows =
    total === 0
      ? []
      : await baseQuery(db)
          .where(where)
          .orderBy(...orderBy(filters.sort))
          .limit(PAGE_SIZE)
          .offset((page - 1) * PAGE_SIZE);

  return {
    listings: await withContactMethods(db, rows),
    total,
    page,
    pageCount,
    priceIgnored: Boolean((filters.minPrice || filters.maxPrice) && !filters.currency),
  };
}

/** Most recently published live listings, for the homepage. */
export async function getRecentListings(
  db: Database,
  {
    limit = 6,
    now = new Date(),
    includeDemo,
  }: { limit?: number; now?: Date; includeDemo: boolean },
) {
  const rows = await baseQuery(db)
    .where(and(...publicConditions(now, includeDemo)))
    .orderBy(desc(listing.publishedAt), asc(listing.id))
    .limit(limit);
  return withContactMethods(db, rows);
}

export type SavedListingCard = ListingCard & {
  /** Still live and taking enquiries. Ended or paused ones stay saved but are shown as such. */
  available: boolean;
};

/**
 * A member's saved listings, newest save first. Listings that have since been
 * removed, are under review or belong to a suspended member are left out;
 * paused and departed ones are kept and marked unavailable.
 */
export async function getSavedListings(
  db: Database,
  userId: string,
  { now = new Date(), includeDemo }: { now?: Date; includeDemo: boolean },
): Promise<SavedListingCard[]> {
  const conditions = [
    eq(listing.kind, "space"),
    inArray(listing.status, VISIBLE_STATUSES),
    publisherNotSuspended(now),
  ];
  if (!includeDemo) conditions.push(eq(listing.isDemo, false));
  const rows = await baseQuery(db)
    .innerJoin(
      savedListing,
      and(eq(savedListing.listingId, listing.id), eq(savedListing.userId, userId)),
    )
    .where(and(...conditions))
    .orderBy(desc(savedListing.createdAt), asc(listing.id))
    .limit(200);
  const cards = await withContactMethods(db, rows);
  return cards.map((c) => ({
    ...c,
    available: c.status === "published" && c.expiresAt > now,
  }));
}

/** All live listings for the sitemap. */
export async function getPublicListingSlugs(db: Database, now = new Date()) {
  return db
    .select({ slug: listing.slug, updatedAt: listing.updatedAt })
    .from(listing)
    .where(and(...publicConditions(now, false)))
    .orderBy(desc(listing.publishedAt))
    .limit(10_000);
}

const VISIBLE_STATUSES: ListingStatus[] = ["published", "paused", "expired"];

export type ListingDetail = ListingCard & {
  publisherId: string;
  description: string | null;
  routeNotes: string | null;
  publisherSince: Date;
  /** What a visitor should see: live, paused, or ended. */
  visibility: "live" | "paused" | "ended" | "owner_preview";
};

/**
 * One listing by slug. Live, paused and expired listings are public (paused
 * and expired ones without contact details). Anything else is only visible
 * to its publisher, as a preview.
 */
export async function getListingBySlug(
  db: Database,
  slug: string,
  {
    now = new Date(),
    viewerId,
    includeDemo,
  }: { now?: Date; viewerId?: string; includeDemo: boolean },
): Promise<ListingDetail | null> {
  const [row] = await baseQuery(db)
    .where(and(eq(listing.slug, slug), eq(listing.kind, "space")))
    .limit(1);
  if (!row) return null;
  if (row.isDemo && !includeDemo) return null;

  const [extra] = await db
    .select({
      publisherId: listing.publisherId,
      description: listing.description,
      routeNotes: listing.routeNotes,
      publisherSince: user.createdAt,
      publisherBanned: user.banned,
      publisherBanExpires: user.banExpires,
    })
    .from(listing)
    .innerJoin(user, eq(user.id, listing.publisherId))
    .where(eq(listing.id, row.id));

  const isOwner = viewerId !== undefined && viewerId === extra.publisherId;
  const suspended =
    Boolean(extra.publisherBanned) &&
    (!extra.publisherBanExpires || extra.publisherBanExpires > now);
  if (suspended && !isOwner) return null;
  const ended = row.expiresAt <= now || row.status === "expired";

  let visibility: ListingDetail["visibility"];
  if (row.status === "published" && !ended) visibility = "live";
  else if (VISIBLE_STATUSES.includes(row.status)) visibility = ended ? "ended" : "paused";
  else if (isOwner) visibility = "owner_preview";
  else return null;

  const [card] = await withContactMethods(db, [row]);
  const { publisherBanned: _b, publisherBanExpires: _e, ...publicExtra } = extra;
  void _b;
  void _e;
  return { ...card, ...publicExtra, visibility };
}

/**
 * Finds a single country a search term refers to, for demand analytics:
 * "Pakistan" → PK, "Karachi, Pakistan" → PK, "London" → GB (largest city with that name).
 */
export async function resolveCountry(db: Database, text: string | undefined) {
  if (!text) return null;
  const parts = text
    .split(",")
    .map((p) => p.trim())
    .filter(Boolean);
  const term = parts[parts.length - 1];
  if (!term) return null;
  const alias = COUNTRY_ALIASES[term.toLowerCase()];
  if (alias) return alias;

  const [byCountry] = await db
    .select({ code: country.code })
    .from(country)
    .where(
      or(
        sql`lower(${country.name}) = ${term.toLowerCase()}`,
        /^[a-z]{2}$/i.test(term) ? eq(country.code, term.toUpperCase()) : undefined,
      ),
    )
    .limit(1);
  if (byCountry) return byCountry.code;
  if (parts.length > 1) return null;

  const [byCity] = await db
    .select({ code: city.countryCode })
    .from(city)
    .where(sql`lower(${city.asciiName}) = ${toAscii(term).toLowerCase()}`)
    .orderBy(desc(city.population))
    .limit(1);
  return byCity?.code ?? null;
}

/** Autocomplete for the search boxes: open countries first, then their cities. */
export async function searchPlaces(db: Database, query: string, limit = 8) {
  const q = query.trim().slice(0, 60);
  if (q.length < 2) return [];
  const escaped = escapeLike(q);
  const alias = COUNTRY_ALIASES[q.toLowerCase()];

  const countries = await db
    .select({ code: country.code, name: country.name })
    .from(country)
    .where(
      and(
        eq(country.listingsEnabled, true),
        or(ilike(country.name, `${escaped}%`), alias ? eq(country.code, alias) : undefined),
      ),
    )
    .orderBy(asc(country.name))
    .limit(3);

  const cities = await db
    .select({ name: city.name, countryName: country.name })
    .from(city)
    .innerJoin(country, eq(country.code, city.countryCode))
    .where(
      and(
        eq(country.listingsEnabled, true),
        or(ilike(city.asciiName, `${escapeLike(toAscii(q))}%`), ilike(city.name, `${escaped}%`)),
      ),
    )
    .orderBy(desc(city.population))
    .limit(limit - countries.length);

  return [
    ...countries.map((c) => ({ label: c.name, kind: "country" as const })),
    ...cities.map((c) => ({ label: `${c.name}, ${c.countryName}`, kind: "city" as const })),
  ];
}

/** Currencies used by live listings, for the price filter. */
export async function getListingCurrencies(
  db: Database,
  { now = new Date(), includeDemo }: { now?: Date; includeDemo: boolean },
) {
  return db
    .selectDistinct({ code: currency.code, name: currency.name })
    .from(listing)
    .innerJoin(currency, eq(currency.code, listing.currencyCode))
    .where(and(...publicConditions(now, includeDemo)))
    .orderBy(asc(currency.code));
}

/** Live listings between two countries, soonest departure first. Same rules as Explore. */
export async function getRouteListings(
  db: Database,
  route: { from: string; to: string },
  {
    now = new Date(),
    includeDemo,
    limit = 24,
  }: { now?: Date; includeDemo: boolean; limit?: number },
) {
  const rows = await baseQuery(db)
    .where(
      and(
        ...publicConditions(now, includeDemo),
        eq(listing.originCountry, route.from),
        eq(listing.destinationCountry, route.to),
      ),
    )
    .orderBy(asc(listing.departureDate), asc(listing.id))
    .limit(limit);
  return withContactMethods(db, rows);
}

/** How many live listings each country pair has. Same rules as Explore. */
export async function getLiveRouteCounts(
  db: Database,
  { now = new Date(), includeDemo }: { now?: Date; includeDemo: boolean },
) {
  const rows = await db
    .select({
      from: listing.originCountry,
      to: listing.destinationCountry,
      live: count(),
    })
    .from(listing)
    .where(and(...publicConditions(now, includeDemo)))
    .groupBy(listing.originCountry, listing.destinationCountry);
  return rows.map((r) => ({ ...r, live: Number(r.live) }));
}
