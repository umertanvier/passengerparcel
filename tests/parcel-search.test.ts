import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { createDb, type DbConnection } from "@/db/create-db";
import { city, country, currency, listing, savedListing, user } from "@/db/schema";
import { isFilteredParcelSearch, parcelsHref, parseParcelParams } from "@/lib/parcel-search-params";
import { createCipher, deriveDevKey } from "@/server/listings/crypto";
import { setListingSaved } from "@/server/listings/saved";
import { getListingBySlug, searchListings } from "@/server/listings/search";
import { changeListingStatus, createListing, type ListingDeps } from "@/server/listings/service";
import { getConversation, startConversation } from "@/server/messaging/service";
import { createParcelRequest } from "@/server/parcels/service";
import {
  getParcelRequestBySlug,
  getSavedParcelRequests,
  getSimilarParcelRequests,
  searchParcelRequests,
} from "@/server/parcels/search";

const NOW = new Date("2027-01-10T09:00:00Z");
let conn: DbConnection;
let deps: ListingDeps;

const DECLARED = {
  declareContents: true,
  notProhibited: true,
  allowInspection: true,
  unsealed: true,
  ownership: true,
  acceptTerms: true,
};

async function postRequest(
  userId: string,
  overrides: Record<string, unknown> = {},
): Promise<{ id: string; slug: string }> {
  const res = await createParcelRequest(
    deps,
    userId,
    {
      originCountry: "CA",
      originCityId: 1,
      destinationCountry: "PK",
      destinationCityId: 2,
      itemName: "Clothing",
      contents: "Three winter jackets and two pairs of jeans, folded, no packaging",
      weightKg: "5",
      neededByDate: "2027-02-15",
      budget: "40",
      currencyCode: "CAD",
      contacts: {
        email: { enabled: true, value: `${userId}@example.com`, consent: true },
        messaging: { enabled: true, value: "", consent: true },
      },
      ...DECLARED,
      ...overrides,
    },
    NOW,
  );
  if (!res.ok) throw new Error(JSON.stringify(res));
  return res.data;
}

async function postSpace(userId: string) {
  const res = await createListing(
    deps,
    userId,
    {
      originCountry: "CA",
      originCityId: 1,
      destinationCountry: "PK",
      destinationCityId: 2,
      departureDate: "2027-02-01",
      enquiryDeadline: "2027-01-28",
      capacityKg: "10",
      pricePerKg: "15",
      currencyCode: "USD",
      contacts: {
        email: { enabled: true, value: "trav@example.com", consent: true },
        messaging: { enabled: true, value: "", consent: true },
      },
      acceptTerms: true,
    },
    NOW,
  );
  if (!res.ok) throw new Error(JSON.stringify(res));
  await conn.db
    .update(listing)
    .set({ status: "published", publishedAt: NOW })
    .where(eq(listing.id, res.data.id));
  const [l] = await conn.db.select().from(listing).where(eq(listing.id, res.data.id));
  return l;
}

const search = (q: Record<string, string> = {}) =>
  searchParcelRequests(conn.db, parseParcelParams(q), { now: NOW, includeDemo: false });

beforeAll(async () => {
  conn = createDb({ pgliteDataDir: "memory://" });
  await conn.migrate();
  deps = { db: conn.db, cipher: createCipher(deriveDevKey("test")) };
  await conn.db.insert(country).values([
    { code: "CA", name: "Canada", listingsEnabled: true },
    { code: "PK", name: "Pakistan", listingsEnabled: true },
  ]);
  await conn.db.insert(city).values([
    { id: 1, countryCode: "CA", name: "Toronto", asciiName: "Toronto", population: 2_700_000 },
    { id: 2, countryCode: "PK", name: "Karachi", asciiName: "Karachi", population: 15_000_000 },
    { id: 3, countryCode: "CA", name: "Calgary", asciiName: "Calgary", population: 1_300_000 },
    { id: 4, countryCode: "PK", name: "Lahore", asciiName: "Lahore", population: 11_000_000 },
  ]);
  await conn.db.insert(currency).values([
    { code: "USD", name: "US Dollar", minorUnits: 2 },
    { code: "CAD", name: "Canadian Dollar", minorUnits: 2 },
  ]);
  for (const id of ["sana", "tariq", "omar"]) {
    await conn.db
      .insert(user)
      .values({ id, name: `${id} Khan`, email: `${id}@example.com`, emailVerified: true });
  }
});

afterAll(async () => {
  await conn.close();
});

beforeEach(async () => {
  await conn.db.delete(savedListing);
  await conn.db.delete(listing);
});

describe("parcel request search links", () => {
  it("reads filters leniently and writes short links", () => {
    const f = parseParcelParams({
      from: "  Toronto ",
      to: "Pakistan",
      date: "2027-02-01",
      maxKg: "99",
      sort: "bogus",
      page: "-3",
    });
    expect(f).toEqual({
      from: "Toronto",
      to: "Pakistan",
      date: "2027-02-01",
      maxKg: 32,
      sort: "needed_soonest",
      page: 1,
    });
    expect(parcelsHref(f)).toBe("/parcels?from=Toronto&to=Pakistan&date=2027-02-01&maxKg=32");
    expect(parseParcelParams({ date: "not-a-date" }).date).toBeUndefined();
    expect(parcelsHref(parseParcelParams({}))).toBe("/parcels");
  });

  it("only the plain list counts as unfiltered (for indexing)", () => {
    expect(isFilteredParcelSearch(parseParcelParams({}))).toBe(false);
    expect(isFilteredParcelSearch(parseParcelParams({ to: "Pakistan" }))).toBe(true);
    expect(isFilteredParcelSearch(parseParcelParams({ sort: "newest" }))).toBe(true);
    expect(isFilteredParcelSearch(parseParcelParams({ page: "2" }))).toBe(true);
  });
});

describe("searching parcel requests", () => {
  it("shows live requests only, never luggage space", async () => {
    await postSpace("tariq");
    const r = await postRequest("sana");
    const res = await search();
    expect(res.total).toBe(1);
    expect(res.requests[0]).toMatchObject({
      id: r.id,
      itemName: "Clothing",
      originCity: "Toronto",
      destinationCountry: "Pakistan",
      neededByDate: "2027-02-15",
      weightKg: 5,
      budgetMinor: 4000,
      contactMethods: ["email", "messaging"],
    });
    // And the luggage space search still shows only luggage space.
    const space = await searchListings(
      conn.db,
      { sort: "soonest", page: 1 },
      { now: NOW, includeDemo: false },
    );
    expect(space.total).toBe(1);
    expect(space.listings[0].departureDate).toBe("2027-02-01");
  });

  it("filters by route, travel date and the space a traveller has", async () => {
    await postRequest("sana", { itemName: "Clothing", weightKg: "5", neededByDate: "2027-02-15" });
    await postRequest("sana", {
      itemName: "Books",
      weightKg: "12",
      neededByDate: "2027-01-20",
      destinationCityId: 4,
    });
    await postRequest("omar", {
      itemName: "Spices",
      weightKg: "2",
      neededByDate: "2027-03-01",
      originCityId: 3,
    });

    expect((await search({ from: "Toronto" })).total).toBe(2);
    expect((await search({ from: "Calgary" })).requests.map((r) => r.itemName)).toEqual(["Spices"]);
    expect((await search({ to: "Lahore" })).requests.map((r) => r.itemName)).toEqual(["Books"]);
    expect((await search({ to: "Pakistan" })).total).toBe(3);
    // Flying on 1 February: Books (needed by 20 January) is too late.
    expect((await search({ date: "2027-02-01" })).requests.map((r) => r.itemName).sort()).toEqual([
      "Clothing",
      "Spices",
    ]);
    // 5 kg of space: only requests up to 5 kg.
    expect((await search({ maxKg: "5" })).requests.map((r) => r.itemName).sort()).toEqual([
      "Clothing",
      "Spices",
    ]);
  });

  it("sorts by date needed, newest or weight", async () => {
    await postRequest("sana", { itemName: "Later", neededByDate: "2027-03-01", weightKg: "1" });
    await postRequest("sana", { itemName: "Sooner", neededByDate: "2027-01-20", weightKg: "9" });
    const names = async (sort: string) => (await search({ sort })).requests.map((r) => r.itemName);
    expect(await names("needed_soonest")).toEqual(["Sooner", "Later"]);
    expect(await names("lightest")).toEqual(["Later", "Sooner"]);
  });

  it("leaves out paused, held, ended and sample requests, and suspended senders", async () => {
    const paused = await postRequest("sana", { itemName: "Paused one" });
    await changeListingStatus(
      conn.db,
      { listingId: paused.id, to: "paused", actor: "publisher", actorId: "sana", ownerId: "sana" },
      NOW,
    );
    const sample = await postRequest("sana", { itemName: "Sample one" });
    await conn.db.update(listing).set({ isDemo: true }).where(eq(listing.id, sample.id));
    await postRequest("omar", { itemName: "Suspended sender" });
    await conn.db.update(user).set({ banned: true }).where(eq(user.id, "omar"));
    await postRequest("tariq", { itemName: "Visible" });
    try {
      expect((await search()).requests.map((r) => r.itemName)).toEqual(["Visible"]);
      // A day after the date needed, it has ended.
      const later = await searchParcelRequests(conn.db, parseParcelParams({}), {
        now: new Date("2027-02-17T00:00:00Z"),
        includeDemo: false,
      });
      expect(later.total).toBe(0);
    } finally {
      await conn.db.update(user).set({ banned: false }).where(eq(user.id, "omar"));
    }
  });
});

describe("a parcel request page", () => {
  it("shows live requests to everyone, and never as a luggage space page", async () => {
    const r = await postRequest("sana", { notes: "Can meet at Union Station" });
    const page = await getParcelRequestBySlug(conn.db, r.slug, { now: NOW, includeDemo: false });
    expect(page).toMatchObject({
      visibility: "live",
      itemName: "Clothing",
      contents: "Three winter jackets and two pairs of jeans, folded, no packaging",
      notes: "Can meet at Union Station",
    });
    expect(await getListingBySlug(conn.db, r.slug, { now: NOW, includeDemo: false })).toBeNull();

    const space = await postSpace("tariq");
    expect(
      await getParcelRequestBySlug(conn.db, space.slug, { now: NOW, includeDemo: false }),
    ).toBeNull();
  });

  it("keeps held requests private to the sender, and marks paused and ended ones", async () => {
    const r = await postRequest("sana");
    await conn.db.update(listing).set({ status: "pending_moderation" }).where(eq(listing.id, r.id));
    const opts = { now: NOW, includeDemo: false };
    expect(await getParcelRequestBySlug(conn.db, r.slug, opts)).toBeNull();
    expect(
      (await getParcelRequestBySlug(conn.db, r.slug, { ...opts, viewerId: "sana" }))?.visibility,
    ).toBe("owner_preview");

    await conn.db.update(listing).set({ status: "paused" }).where(eq(listing.id, r.id));
    expect((await getParcelRequestBySlug(conn.db, r.slug, opts))?.visibility).toBe("paused");
    const ended = await getParcelRequestBySlug(conn.db, r.slug, {
      ...opts,
      now: new Date("2027-03-01T00:00:00Z"),
    });
    expect(ended?.visibility).toBe("ended");
  });

  it("suggests other live requests on the same countries", async () => {
    const a = await postRequest("sana", { itemName: "First" });
    await postRequest("omar", { itemName: "Second" });
    const similar = await getSimilarParcelRequests(
      conn.db,
      { id: a.id, originCountryCode: "CA", destinationCountryCode: "PK" },
      { now: NOW, includeDemo: false },
    );
    expect(similar.map((s) => s.itemName)).toEqual(["Second"]);
  });
});

describe("saving and messaging about a request", () => {
  it("lets members save a live request, but not their own", async () => {
    const r = await postRequest("sana");
    const opts = { now: NOW, includeDemo: false };
    expect(await setListingSaved(conn.db, "tariq", r.id, true, opts)).toEqual({
      ok: true,
      saved: true,
    });
    expect((await setListingSaved(conn.db, "sana", r.id, true, opts)).ok).toBe(false);
    const saved = await getSavedParcelRequests(conn.db, "tariq", opts);
    expect(saved.map((s) => [s.id, s.available])).toEqual([[r.id, true]]);
  });

  it("starts a private conversation that links back to the request page", async () => {
    const r = await postRequest("sana");
    const res = await startConversation(
      conn.db,
      { userId: "tariq", listingId: r.id, body: "I fly on 1 Feb and can help" },
      NOW,
    );
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    const c = await getConversation(conn.db, "sana", res.conversationId, NOW);
    expect(c?.listing).toMatchObject({
      path: `/parcels/${r.slug}`,
      isRequest: true,
      live: true,
    });
    expect(c?.listingLabel).toContain("Parcel request: Clothing");
  });
});
