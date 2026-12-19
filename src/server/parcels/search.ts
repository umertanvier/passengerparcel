import { aliasedTable, and, asc, count, desc, eq, gte, inArray, lte, sql } from "drizzle-orm";
import type { Database } from "@/db/create-db";
import { city, country, currency, listing, listingContact, savedListing, user } from "@/db/schema";
import { CONTACT_METHODS, type ContactMethod, type ListingStatus } from "@/lib/listing-rules";
import type { ParcelFilters } from "@/lib/parcel-search-params";
import { placeCondition, publicConditions, publisherNotSuspended } from "@/server/listings/search";

/**
 * Public reads for parcel requests (listing rows with kind "request"). They
 * follow the same visibility rules as luggage space: live means published and
 * not past expiry, suspended members are hidden, and sample data never shows
 * in production.
 */

export const PARCEL_PAGE_SIZE = 12;

const originCity = aliasedTable(city, "origin_city");
const destinationCity = aliasedTable(city, "destination_city");
const originCountry = aliasedTable(country, "origin_country_t");
const destinationCountry = aliasedTable(country, "destination_country_t");

const cardColumns = {
  id: listing.id,
  slug: listing.slug,
  status: listing.status,
  itemName: listing.itemName,
  originCity: originCity.name,
  originCountryCode: listing.originCountry,
  originCountry: originCountry.name,
  destinationCity: destinationCity.name,
  destinationCountryCode: listing.destinationCountry,
  destinationCountry: destinationCountry.name,
  neededByDate: listing.neededByDate,
  weightKg: listing.capacityKg,
  budgetMinor: listing.budgetMinor,
  currencyCode: listing.currencyCode,
  minorUnits: currency.minorUnits,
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

type RawRow = Awaited<ReturnType<ReturnType<typeof baseQuery>["execute"]>>[number];

export type ParcelRequestCard = Omit<RawRow, "itemName" | "neededByDate"> & {
  itemName: string;
  neededByDate: string;
  contactMethods: ContactMethod[];
};

/** Adds each request's contact methods (never the values). Request rows always have these fields. */
async function toCards(db: Database, rows: RawRow[]): Promise<ParcelRequestCard[]> {
  if (rows.length === 0) return [];
  const contacts = await db
    .select({ listingId: listingContact.listingId, method: listingContact.method })
    .from(listingContact)
    .where(
      inArray(
        listingContact.listingId,
        rows.map((r) => r.id),
      ),
    );
  return rows.map((r) => ({
    ...r,
    itemName: r.itemName ?? "",
    neededByDate: r.neededByDate ?? "",
    contactMethods: CONTACT_METHODS.filter((m) =>
      contacts.some((c) => c.listingId === r.id && c.method === m),
    ),
  }));
}

function filterConditions(f: Omit<ParcelFilters, "sort" | "page">) {
  return [
    f.from ? placeCondition(f.from, originCity, originCountry) : undefined,
    f.to ? placeCondition(f.to, destinationCity, destinationCountry) : undefined,
    // Still needed on or after the day the traveller flies.
    f.date ? gte(listing.neededByDate, f.date) : undefined,
    f.maxKg ? lte(listing.capacityKg, f.maxKg) : undefined,
  ].filter((c) => c !== undefined);
}

function orderBy(sort: ParcelFilters["sort"]) {
  switch (sort) {
    case "newest":
      return [desc(listing.publishedAt), asc(listing.id)];
    case "lightest":
      return [asc(listing.capacityKg), asc(listing.neededByDate), asc(listing.id)];
    default:
      return [asc(listing.neededByDate), desc(listing.publishedAt), asc(listing.id)];
  }
}

export type ParcelSearchResult = {
  requests: ParcelRequestCard[];
  total: number;
  page: number;
  pageCount: number;
};

export async function searchParcelRequests(
  db: Database,
  filters: ParcelFilters,
  { now = new Date(), includeDemo }: { now?: Date; includeDemo: boolean },
): Promise<ParcelSearchResult> {
  const where = and(...publicConditions(now, includeDemo, "request"), ...filterConditions(filters));
  const [{ total }] = await db
    .select({ total: count() })
    .from(listing)
    .innerJoin(originCity, eq(originCity.id, listing.originCityId))
    .innerJoin(destinationCity, eq(destinationCity.id, listing.destinationCityId))
    .innerJoin(originCountry, eq(originCountry.code, listing.originCountry))
    .innerJoin(destinationCountry, eq(destinationCountry.code, listing.destinationCountry))
    .where(where);
  const pageCount = Math.max(1, Math.ceil(total / PARCEL_PAGE_SIZE));
  const page = Math.min(filters.page, pageCount);
  const rows =
    total === 0
      ? []
      : await baseQuery(db)
          .where(where)
          .orderBy(...orderBy(filters.sort))
          .limit(PARCEL_PAGE_SIZE)
          .offset((page - 1) * PARCEL_PAGE_SIZE);
  return { requests: await toCards(db, rows), total, page, pageCount };
}

const VISIBLE_STATUSES: ListingStatus[] = ["published", "paused", "expired"];

export type ParcelRequestDetail = ParcelRequestCard & {
  contents: string;
  notes: string | null;
  publisherSince: Date;
  visibility: "live" | "paused" | "ended" | "owner_preview";
};

/**
 * One parcel request by slug. Live, paused and ended requests are public
 * (contact details only while live). Anything else, such as a request held
 * for review, is visible to its sender only.
 */
export async function getParcelRequestBySlug(
  db: Database,
  slug: string,
  {
    now = new Date(),
    viewerId,
    includeDemo,
  }: { now?: Date; viewerId?: string; includeDemo: boolean },
): Promise<ParcelRequestDetail | null> {
  const [row] = await baseQuery(db)
    .where(and(eq(listing.slug, slug), eq(listing.kind, "request")))
    .limit(1);
  if (!row) return null;
  if (row.isDemo && !includeDemo) return null;

  const [extra] = await db
    .select({
      contents: listing.description,
      notes: listing.routeNotes,
      publisherSince: user.createdAt,
      banned: user.banned,
      banExpires: user.banExpires,
    })
    .from(listing)
    .innerJoin(user, eq(user.id, listing.publisherId))
    .where(eq(listing.id, row.id));

  const isOwner = viewerId !== undefined && viewerId === row.publisherId;
  const suspended = Boolean(extra.banned) && (!extra.banExpires || extra.banExpires > now);
  if (suspended && !isOwner) return null;
  const ended = row.expiresAt <= now || row.status === "expired";

  let visibility: ParcelRequestDetail["visibility"];
  if (row.status === "published" && !ended) visibility = "live";
  else if (VISIBLE_STATUSES.includes(row.status)) visibility = ended ? "ended" : "paused";
  else if (isOwner) visibility = "owner_preview";
  else return null;

  const [card] = await toCards(db, [row]);
  return {
    ...card,
    contents: extra.contents ?? "",
    notes: extra.notes,
    publisherSince: extra.publisherSince,
    visibility,
  };
}

/** Other live requests on the same country pair, for the detail page. */
export async function getSimilarParcelRequests(
  db: Database,
  r: Pick<ParcelRequestCard, "id" | "originCountryCode" | "destinationCountryCode">,
  {
    now = new Date(),
    includeDemo,
    limit = 3,
  }: { now?: Date; includeDemo: boolean; limit?: number },
) {
  const rows = await baseQuery(db)
    .where(
      and(
        ...publicConditions(now, includeDemo, "request"),
        eq(listing.originCountry, r.originCountryCode),
        eq(listing.destinationCountry, r.destinationCountryCode),
        sql`${listing.id} <> ${r.id}`,
      ),
    )
    .orderBy(asc(listing.neededByDate), asc(listing.id))
    .limit(limit);
  return toCards(db, rows);
}

export type SavedParcelRequestCard = ParcelRequestCard & { available: boolean };

/** A member's saved parcel requests, newest save first (ended ones kept and marked). */
export async function getSavedParcelRequests(
  db: Database,
  userId: string,
  { now = new Date(), includeDemo }: { now?: Date; includeDemo: boolean },
): Promise<SavedParcelRequestCard[]> {
  const conditions = [
    eq(listing.kind, "request"),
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
  const cards = await toCards(db, rows);
  return cards.map((c) => ({
    ...c,
    available: c.status === "published" && c.expiresAt > now,
  }));
}

/** Live, real requests for the sitemap (used from Stage 7). */
export async function getPublicParcelSlugs(db: Database, now = new Date()) {
  return db
    .select({ slug: listing.slug, updatedAt: listing.updatedAt })
    .from(listing)
    .where(and(...publicConditions(now, false, "request")))
    .orderBy(desc(listing.publishedAt))
    .limit(10_000);
}

/** Most recently posted live requests, for the homepage. */
export async function getRecentParcelRequests(
  db: Database,
  {
    limit = 3,
    now = new Date(),
    includeDemo,
  }: { limit?: number; now?: Date; includeDemo: boolean },
) {
  const rows = await baseQuery(db)
    .where(and(...publicConditions(now, includeDemo, "request")))
    .orderBy(desc(listing.publishedAt), asc(listing.id))
    .limit(limit);
  return toCards(db, rows);
}

/** Whether one live request matches saved parcel request filters (for email alerts). */
export async function parcelRequestMatches(
  db: Database,
  listingId: string,
  filters: Omit<ParcelFilters, "sort" | "page">,
  now = new Date(),
) {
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
        ...publicConditions(now, false, "request"),
        ...filterConditions(filters),
      ),
    )
    .limit(1);
  return Boolean(row);
}
