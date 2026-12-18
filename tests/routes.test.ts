import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { LAUNCH_ROUTES, ARRIVAL_CUSTOMS } from "@/content/routes";
import { createDb, type DbConnection } from "@/db/create-db";
import { city, country, currency, listing, user } from "@/db/schema";
import {
  countrySlug,
  INDEX_MIN_LISTINGS,
  parseRouteSlug,
  priceRanges,
  routePath,
  routeVisibility,
} from "@/lib/routes";
import { buildSitemap } from "@/lib/sitemap";
import { createCipher, deriveDevKey } from "@/server/listings/crypto";
import { createListing, type ListingDeps } from "@/server/listings/service";
import { getRoute, listRoutes } from "@/server/routes/service";

const COUNTRIES = [
  { code: "CA", name: "Canada" },
  { code: "PK", name: "Pakistan" },
  { code: "GB", name: "United Kingdom" },
  { code: "TL", name: "Timor-Leste" },
  { code: "TG", name: "Togo" },
  { code: "CI", name: "Côte d’Ivoire" },
];

describe("route addresses", () => {
  it("makes readable country slugs", () => {
    expect(countrySlug("United Kingdom")).toBe("united-kingdom");
    expect(countrySlug("Côte d’Ivoire")).toBe("cote-d-ivoire");
    expect(countrySlug("Bosnia & Herzegovina")).toBe("bosnia-and-herzegovina");
    expect(routePath(COUNTRIES[0], COUNTRIES[1])).toBe("/routes/canada-to-pakistan");
  });

  it("reads them back, even when a country name contains “to”", () => {
    const at = (slug: string) => {
      const r = parseRouteSlug(slug, COUNTRIES);
      return r && `${r.from.code}>${r.to.code}`;
    };
    expect(at("canada-to-pakistan")).toBe("CA>PK");
    expect(at("united-kingdom-to-pakistan")).toBe("GB>PK");
    expect(at("timor-leste-to-togo")).toBe("TL>TG");
    expect(at("togo-to-timor-leste")).toBe("TG>TL");
    expect(at("cote-d-ivoire-to-canada")).toBe("CI>CA");
    // Unknown, same-country, malformed and oversized slugs have no page.
    for (const bad of [
      "canada-to-narnia",
      "canada-to-canada",
      "canada",
      "Canada-to-Pakistan",
      "x".repeat(200),
    ]) {
      expect(parseRouteSlug(bad, COUNTRIES), bad).toBeNull();
    }
  });
});

describe("which route pages exist and are indexed", () => {
  it("keeps launch routes, and indexes others only with enough listings", () => {
    expect(routeVisibility({ launch: true, live: 0 })).toBe("index");
    expect(routeVisibility({ launch: false, live: 0 })).toBe("missing");
    expect(routeVisibility({ launch: false, live: 1 })).toBe("noindex");
    expect(routeVisibility({ launch: false, live: INDEX_MIN_LISTINGS - 1 })).toBe("noindex");
    expect(routeVisibility({ launch: false, live: INDEX_MIN_LISTINGS })).toBe("index");
  });

  it("has guidance for each launch route's destination, from an official https source", () => {
    for (const r of LAUNCH_ROUTES) {
      const link = ARRIVAL_CUSTOMS[r.to];
      expect(link, `${r.from}>${r.to}`).toBeDefined();
      expect(new URL(link.href).protocol).toBe("https:");
      expect(r.intro).not.toMatch(/\d/); // No figures that could go out of date.
    }
  });

  it("summarises prices per currency, the most used first", () => {
    const l = (currencyCode: string, pricePerKgMinor: number) => ({
      currencyCode,
      minorUnits: 2,
      pricePerKgMinor,
    });
    expect(priceRanges([l("CAD", 1800), l("USD", 1500), l("CAD", 1200)])).toEqual([
      { currencyCode: "CAD", minorUnits: 2, min: 1200, max: 1800 },
      { currencyCode: "USD", minorUnits: 2, min: 1500, max: 1500 },
    ]);
    expect(priceRanges([])).toEqual([]);
  });

  it("puts only the paths it is given in the sitemap", () => {
    const urls = buildSitemap("https://example.test", [], undefined, [
      "/routes/canada-to-pakistan",
    ]);
    expect(urls.map((u) => new URL(u.url).pathname)).toContain("/routes/canada-to-pakistan");
    expect(urls.map((u) => new URL(u.url).pathname)).toContain("/routes");
  });
});

describe("route pages from the database", () => {
  const NOW = new Date("2027-01-10T09:00:00Z");
  let conn: DbConnection;
  let deps: ListingDeps;

  async function live(from: string, fromCity: number, to: string, toCity: number, extra = {}) {
    const res = await createListing(
      deps,
      "alice",
      {
        originCountry: from,
        originCityId: fromCity,
        destinationCountry: to,
        destinationCityId: toCity,
        departureDate: "2027-02-01",
        enquiryDeadline: "2027-01-28",
        capacityKg: "10",
        pricePerKg: "15.50",
        currencyCode: "USD",
        contacts: {
          email: { enabled: true, value: "a@example.com", consent: true },
          messaging: { enabled: false, value: "", consent: false },
        },
        acceptTerms: true,
      },
      NOW,
    );
    if (!res.ok) throw new Error(JSON.stringify(res));
    await conn.db
      .update(listing)
      .set({ status: "published", publishedAt: NOW, ...extra })
      .where(eq(listing.id, res.data.id));
    return res.data.id;
  }

  beforeAll(async () => {
    conn = createDb({ pgliteDataDir: "memory://" });
    await conn.migrate();
    deps = { db: conn.db, cipher: createCipher(deriveDevKey("test")) };
    await conn.db.insert(country).values([
      { code: "CA", name: "Canada", listingsEnabled: true },
      { code: "PK", name: "Pakistan", listingsEnabled: true },
      { code: "GB", name: "United Kingdom", listingsEnabled: true },
      { code: "AE", name: "United Arab Emirates", listingsEnabled: true },
      { code: "NG", name: "Nigeria", listingsEnabled: true },
      { code: "US", name: "United States", listingsEnabled: false },
    ]);
    await conn.db.insert(city).values([
      { id: 1, countryCode: "CA", name: "Toronto", asciiName: "Toronto", population: 2_700_000 },
      { id: 2, countryCode: "PK", name: "Karachi", asciiName: "Karachi", population: 15_000_000 },
      { id: 3, countryCode: "GB", name: "London", asciiName: "London", population: 9_000_000 },
      { id: 4, countryCode: "NG", name: "Lagos", asciiName: "Lagos", population: 15_000_000 },
    ]);
    await conn.db.insert(currency).values({ code: "USD", name: "US Dollar", minorUnits: 2 });
    await conn.db
      .insert(user)
      .values({ id: "alice", name: "alice", email: "alice@example.com", emailVerified: true });
  });

  afterAll(async () => {
    await conn.close();
  });

  beforeEach(async () => {
    await conn.db.delete(listing);
  });

  const opts = { now: NOW, includeDemo: false };

  it("lists the launch routes even with no listings, and nothing else", async () => {
    const routes = await listRoutes(conn.db, opts);
    expect(routes.map((r) => r.path)).toEqual([
      "/routes/canada-to-pakistan",
      "/routes/pakistan-to-canada",
      "/routes/united-kingdom-to-pakistan",
      "/routes/pakistan-to-united-kingdom",
      "/routes/united-arab-emirates-to-pakistan",
    ]);
    expect(routes.every((r) => r.launch && r.live === 0 && r.visibility === "index")).toBe(true);
    expect(await getRoute(conn.db, "united-kingdom-to-nigeria", opts)).toBeNull();
  });

  it("adds a route once it has live listings, and indexes it from the third", async () => {
    await live("GB", 3, "NG", 4);
    let uk = (await listRoutes(conn.db, opts)).find((r) => r.to.code === "NG");
    expect(uk).toMatchObject({ live: 1, launch: false, visibility: "noindex" });
    expect(await getRoute(conn.db, "united-kingdom-to-nigeria", opts)).toMatchObject({
      visibility: "noindex",
      listings: [expect.objectContaining({ originCity: "London", destinationCity: "Lagos" })],
    });

    await live("GB", 3, "NG", 4, { capacityKg: 5 });
    await live("GB", 3, "NG", 4, { capacityKg: 6 });
    uk = (await listRoutes(conn.db, opts)).find((r) => r.to.code === "NG");
    expect(uk).toMatchObject({ live: 3, visibility: "index" });
  });

  it("counts only what Explore would show", async () => {
    await live("CA", 1, "PK", 2);
    await live("CA", 1, "PK", 2, { isDemo: true }); // sample data
    await live("CA", 1, "PK", 2, { status: "paused" });
    await live("CA", 1, "PK", 2, { expiresAt: new Date("2027-01-01T00:00:00Z") }); // departed
    const route = await getRoute(conn.db, "canada-to-pakistan", opts);
    expect(route?.listings).toHaveLength(1);
    expect((await listRoutes(conn.db, opts))[0]).toMatchObject({ live: 1 });
  });

  it("has no page for a country that isn't open to listings, or an unknown slug", async () => {
    expect(await getRoute(conn.db, "united-states-to-pakistan", opts)).toBeNull();
    expect(await getRoute(conn.db, "canada-to-narnia", opts)).toBeNull();
  });
});
