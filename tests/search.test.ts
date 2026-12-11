import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { createDb, type DbConnection } from "@/db/create-db";
import {
  city,
  contactRevealEvent,
  country,
  currency,
  listing,
  listingContact,
  searchClick,
  searchEvent,
  user,
} from "@/db/schema";
import { computeExpiresAt } from "@/lib/listing-rules";
import { parseSearchParams, searchHref, type SearchFilters } from "@/lib/search-params";
import { createCipher, deriveDevKey } from "@/server/listings/crypto";
import { REVEAL_LIMITS, revealContacts } from "@/server/listings/contact";
import { logSearchClick, logSearchEvent } from "@/server/listings/analytics";
import {
  getListingBySlug,
  getRecentListings,
  resolveCountry,
  searchListings,
  searchPlaces,
} from "@/server/listings/search";
import type { ListingDeps } from "@/server/listings/service";

const NOW = new Date("2027-01-10T09:00:00Z");
let conn: DbConnection;
let deps: ListingDeps;

const f = (overrides: Partial<SearchFilters> = {}): SearchFilters => ({
  sort: "soonest",
  page: 1,
  ...overrides,
});

let n = 0;
async function addListing(
  o: Partial<typeof listing.$inferInsert> & { contacts?: Record<string, string> } = {},
) {
  const { contacts = { whatsapp: "+923001234567" }, ...overrides } = o;
  n++;
  const departureDate = overrides.departureDate ?? "2027-02-01";
  const [row] = await conn.db
    .insert(listing)
    .values({
      slug: `listing-${n}`,
      publisherId: "alice",
      originCountry: "PK",
      originCityId: 1,
      destinationCountry: "GB",
      destinationCityId: 2,
      departureDate,
      enquiryDeadline: departureDate,
      capacityKg: 10,
      pricePerKgMinor: 1000,
      currencyCode: "USD",
      status: "published",
      termsAcceptedAt: NOW,
      termsVersion: "test",
      publishedAt: new Date(NOW.getTime() - n * 60_000),
      expiresAt: computeExpiresAt(departureDate),
      ...overrides,
    })
    .returning();
  for (const [method, value] of Object.entries(contacts)) {
    await conn.db.insert(listingContact).values({
      listingId: row.id,
      method: method as "whatsapp",
      valueEncrypted: deps.cipher.encrypt(value),
      consentedAt: NOW,
      consentVersion: "test",
    });
  }
  return row;
}

const slugs = (r: { listings: { slug: string }[] }) => r.listings.map((l) => l.slug);
const search = (filters: Partial<SearchFilters>, includeDemo = false) =>
  searchListings(conn.db, f(filters), { now: NOW, includeDemo });

const ids: Record<string, string> = {};

beforeAll(async () => {
  conn = createDb({ pgliteDataDir: "memory://" });
  await conn.migrate();
  deps = { db: conn.db, cipher: createCipher(deriveDevKey("test")) };
  await conn.db.insert(country).values([
    { code: "PK", name: "Pakistan", listingsEnabled: true },
    { code: "GB", name: "United Kingdom", listingsEnabled: true },
    { code: "AE", name: "United Arab Emirates", listingsEnabled: true },
    { code: "CA", name: "Canada", listingsEnabled: false },
  ]);
  await conn.db.insert(city).values([
    { id: 1, countryCode: "PK", name: "Karachi", asciiName: "Karachi", population: 15_000_000 },
    { id: 2, countryCode: "GB", name: "London", asciiName: "London", population: 9_000_000 },
    { id: 3, countryCode: "GB", name: "Manchester", asciiName: "Manchester", population: 550_000 },
    { id: 4, countryCode: "AE", name: "Dubai", asciiName: "Dubai", population: 3_000_000 },
    { id: 5, countryCode: "PK", name: "Lahore", asciiName: "Lahore", population: 11_000_000 },
    { id: 6, countryCode: "CA", name: "London", asciiName: "London", population: 400_000 },
  ]);
  await conn.db.insert(currency).values([
    { code: "USD", name: "US Dollar", minorUnits: 2 },
    { code: "GBP", name: "Pound Sterling", minorUnits: 2 },
  ]);
  await conn.db.insert(user).values([
    { id: "alice", name: "Alice", email: "alice@example.com", emailVerified: true },
    { id: "bob", name: "Bob", email: "bob@example.com", emailVerified: true },
  ]);

  // Live listings
  ids.khiLon = (
    await addListing({
      slug: "khi-lon",
      contacts: { whatsapp: "+923001234567", email: "alice@example.com" },
    })
  ).id;
  ids.lheMan = (
    await addListing({
      slug: "lhe-man",
      originCityId: 5,
      destinationCityId: 3,
      departureDate: "2027-02-10",
      capacityKg: 25,
      pricePerKgMinor: 800,
      airlineName: "Example Air",
    })
  ).id;
  ids.khiDxb = (
    await addListing({
      slug: "khi-dxb",
      destinationCountry: "AE",
      destinationCityId: 4,
      departureDate: "2027-01-15",
      pricePerKgMinor: 1500,
      currencyCode: "GBP",
    })
  ).id;
  // Not public
  ids.paused = (await addListing({ slug: "paused", status: "paused" })).id;
  ids.draft = (
    await addListing({ slug: "draft", status: "pending_payment", publishedAt: null })
  ).id;
  ids.past = (await addListing({ slug: "past", departureDate: "2027-01-05" })).id;
  ids.demo = (await addListing({ slug: "demo", isDemo: true })).id;
});

afterAll(async () => {
  await conn.close();
});

describe("search params", () => {
  it("drops invalid values and normalises ranges", () => {
    const p = parseSearchParams({
      from: "  Karachi  ",
      date: "2027-02-30",
      after: "2027-03-01",
      before: "2027-02-01",
      minKg: "-4",
      minPrice: "20",
      maxPrice: "5",
      currency: "usd",
      sort: "bogus",
      page: "9999",
    });
    expect(p).toMatchObject({
      from: "Karachi",
      date: undefined,
      after: "2027-02-01",
      before: "2027-03-01",
      minKg: undefined,
      minPrice: "5",
      maxPrice: "20",
      currency: "USD",
      sort: "soonest",
      page: 50,
    });
  });

  it("round-trips through the URL", () => {
    const filters = parseSearchParams({
      from: "Karachi, Pakistan",
      to: "UK",
      after: "2027-02-01",
      sort: "price_low",
      page: "2",
    });
    expect(parseSearchParams(new URL(`http://x${searchHref(filters)}`).searchParams)).toEqual(
      filters,
    );
    expect(searchHref(f())).toBe("/explore");
  });
});

describe("searchListings", () => {
  it("shows only live, current, real listings", async () => {
    const r = await search({});
    expect(slugs(r).sort()).toEqual(["khi-dxb", "khi-lon", "lhe-man"]);
    expect(r.total).toBe(3);
  });

  it("includes sample listings only when allowed", async () => {
    expect(slugs(await search({}, true))).toContain("demo");
  });

  it("matches by city, country, partial text, aliases and 'City, Country'", async () => {
    expect(slugs(await search({ from: "karachi" })).sort()).toEqual(["khi-dxb", "khi-lon"]);
    expect(slugs(await search({ from: "Pakistan" }))).toHaveLength(3);
    expect(slugs(await search({ to: "manch" }))).toEqual(["lhe-man"]);
    expect(slugs(await search({ to: "UK" })).sort()).toEqual(["khi-lon", "lhe-man"]);
    expect(slugs(await search({ to: "London, United Kingdom" }))).toEqual(["khi-lon"]);
    expect(slugs(await search({ to: "London, Canada" }))).toEqual([]);
    expect(slugs(await search({ from: "Karachi", to: "Dubai" }))).toEqual(["khi-dxb"]);
  });

  it("treats wildcard characters literally", async () => {
    expect((await search({ from: "%" })).total).toBe(0);
    expect((await search({ from: "_" })).total).toBe(0);
  });

  it("filters by exact date and by date range", async () => {
    expect(slugs(await search({ date: "2027-02-01" }))).toEqual(["khi-lon"]);
    expect(slugs(await search({ after: "2027-01-20" })).sort()).toEqual(["khi-lon", "lhe-man"]);
    expect(slugs(await search({ before: "2027-01-31" }))).toEqual(["khi-dxb"]);
  });

  it("filters by capacity, airline and currency", async () => {
    expect(slugs(await search({ minKg: 20 }))).toEqual(["lhe-man"]);
    expect(slugs(await search({ airline: "example" }))).toEqual(["lhe-man"]);
    expect(slugs(await search({ currency: "GBP" }))).toEqual(["khi-dxb"]);
  });

  it("filters price within the chosen currency, and ignores price without a currency", async () => {
    expect(slugs(await search({ currency: "USD", maxPrice: "9" }))).toEqual(["lhe-man"]);
    expect(slugs(await search({ currency: "USD", minPrice: "9.5" }))).toEqual(["khi-lon"]);
    const ignored = await search({ maxPrice: "1" });
    expect(ignored.priceIgnored).toBe(true);
    expect(ignored.total).toBe(3);
  });

  it("supports all six sort orders", async () => {
    expect(slugs(await search({ sort: "soonest" }))).toEqual(["khi-dxb", "khi-lon", "lhe-man"]);
    expect(slugs(await search({ sort: "latest" }))).toEqual(["lhe-man", "khi-lon", "khi-dxb"]);
    expect(slugs(await search({ sort: "capacity" }))[0]).toBe("lhe-man");
    expect(slugs(await search({ sort: "newest" }))[0]).toBe("khi-lon"); // published first in setup
    // Price sorts compare within a currency (GBP before USD alphabetically).
    expect(slugs(await search({ sort: "price_low" }))).toEqual(["khi-dxb", "lhe-man", "khi-lon"]);
    expect(slugs(await search({ sort: "price_high" }))).toEqual(["khi-dxb", "khi-lon", "lhe-man"]);
  });

  it("paginates and clamps out-of-range pages", async () => {
    const r = await search({ page: 7 });
    expect(r.page).toBe(1);
    expect(r.pageCount).toBe(1);
  });

  it("lists selected contact methods but never their values", async () => {
    const r = await search({ from: "Karachi", to: "London" });
    expect(r.listings[0].contactMethods).toEqual(["whatsapp", "email"]);
    expect(JSON.stringify(r)).not.toContain("923001234567");
    expect(JSON.stringify(r)).not.toContain("alice@example.com");
  });

  it("returns recent listings newest first", async () => {
    const recent = await getRecentListings(conn.db, { now: NOW, includeDemo: false, limit: 2 });
    expect(recent.map((l) => l.slug)).toEqual(["khi-lon", "lhe-man"]);
  });
});

describe("listing page visibility", () => {
  const get = (slug: string, viewerId?: string) =>
    getListingBySlug(conn.db, slug, { now: NOW, viewerId, includeDemo: false });

  it("shows live listings, and paused or ended ones without being live", async () => {
    expect((await get("khi-lon"))?.visibility).toBe("live");
    expect((await get("paused"))?.visibility).toBe("paused");
    expect((await get("past"))?.visibility).toBe("ended");
  });

  it("hides unpaid listings from everyone except the publisher", async () => {
    expect(await get("draft")).toBeNull();
    expect(await get("draft", "bob")).toBeNull();
    expect((await get("draft", "alice"))?.visibility).toBe("owner_preview");
  });

  it("hides sample listings when they're not allowed", async () => {
    expect(await get("demo")).toBeNull();
  });
});

describe("contact reveal", () => {
  const reveal = (listingId: string, viewerHash = "viewer-1", now = NOW) =>
    revealContacts(deps, { listingId, viewerHash, routeLabel: "Karachi to London" }, now);

  it("returns only the selected methods, with working links", async () => {
    const r = await reveal(ids.khiLon);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.contacts.map((c) => c.method)).toEqual(["whatsapp", "email"]);
    expect(r.contacts[0].href).toMatch(/^https:\/\/wa\.me\/923001234567\?text=/);
    expect(r.contacts[0].display).toBe("+92 300 1234567");
    expect(r.contacts[1].href).toMatch(/^mailto:alice@example\.com\?subject=/);
  });

  it("refuses paused, unpaid, ended and sample listings", async () => {
    for (const id of [ids.paused, ids.draft, ids.past]) {
      expect(await reveal(id)).toMatchObject({ ok: false, reason: "unavailable" });
    }
    expect(await reveal(ids.demo)).toMatchObject({ ok: false, reason: "sample" });
  });

  it("limits how many different listings one visitor can reveal", async () => {
    const viewer = "scraper";
    const extra: string[] = [];
    for (let i = 0; i < REVEAL_LIMITS.perHour + 1; i++) {
      extra.push((await addListing({ slug: `bulk-${i}` })).id);
    }
    for (let i = 0; i < REVEAL_LIMITS.perHour; i++) {
      expect((await reveal(extra[i], viewer)).ok).toBe(true);
    }
    expect(await reveal(extra[REVEAL_LIMITS.perHour], viewer)).toMatchObject({
      ok: false,
      reason: "rate_limited",
    });
    // Re-opening one they already revealed still works.
    expect((await reveal(extra[0], viewer)).ok).toBe(true);
    // Another visitor is unaffected.
    expect((await reveal(extra[REVEAL_LIMITS.perHour], "someone-else")).ok).toBe(true);
    const events = await conn.db
      .select()
      .from(contactRevealEvent)
      .where(eq(contactRevealEvent.viewerHash, viewer));
    expect(events.length).toBe(REVEAL_LIMITS.perHour + 1);
  });
});

describe("analytics", () => {
  it("resolves the country a search refers to", async () => {
    expect(await resolveCountry(conn.db, "Pakistan")).toBe("PK");
    expect(await resolveCountry(conn.db, "Karachi, Pakistan")).toBe("PK");
    expect(await resolveCountry(conn.db, "london")).toBe("GB"); // the larger London
    expect(await resolveCountry(conn.db, "UK")).toBe("GB");
    expect(await resolveCountry(conn.db, "Atlantis")).toBeNull();
  });

  it("logs searches without personal data, and clicks once", async () => {
    const id = crypto.randomUUID();
    await logSearchEvent(conn.db, {
      id,
      filters: f({ from: "Karachi", to: "Atlantis", minKg: 5 }),
      resultCount: 0,
      sessionHash: "abc",
    });
    const [row] = await conn.db.select().from(searchEvent).where(eq(searchEvent.id, id));
    expect(row).toMatchObject({ originCountry: "PK", destinationCountry: null, resultCount: 0 });
    expect(row.filters).toMatchObject({ minKg: 5, sort: "soonest" });

    const [l] = await conn.db
      .insert(user)
      .values({ id: "carol", name: "C", email: "c@example.com" })
      .returning();
    const target = await addListing({ slug: "clicked", publisherId: l.id });
    await logSearchClick(conn.db, id, target.id);
    await logSearchClick(conn.db, id, target.id);
    await logSearchClick(conn.db, crypto.randomUUID(), target.id); // unknown search: ignored
    expect(await conn.db.select().from(searchClick)).toHaveLength(1);
  });
});

describe("autocomplete", () => {
  it("suggests open countries and their cities only", async () => {
    const places = await searchPlaces(conn.db, "lon");
    expect(places).toEqual([{ label: "London, United Kingdom", kind: "city" }]); // not London, Canada
    expect((await searchPlaces(conn.db, "pak"))[0]).toEqual({ label: "Pakistan", kind: "country" });
    expect((await searchPlaces(conn.db, "uae"))[0]).toEqual({
      label: "United Arab Emirates",
      kind: "country",
    });
    expect(await searchPlaces(conn.db, "k")).toEqual([]);
  });
});
