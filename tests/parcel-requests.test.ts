import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { eq, sql } from "drizzle-orm";
import { createDb, type DbConnection } from "@/db/create-db";
import {
  city,
  conversation,
  country,
  currency,
  listing,
  listingContact,
  listingEvent,
  payment,
  riskRule,
  routeRule,
  user,
} from "@/db/schema";
import { asSpace } from "@/lib/listing-kind";
import {
  PARCEL_DECLARATIONS,
  PARCEL_LIMITS,
  parcelRequestSchema,
} from "@/lib/validation/parcel-request";
import { revealContacts } from "@/server/listings/contact";
import { createCipher, deriveDevKey } from "@/server/listings/crypto";
import {
  getListingBySlug,
  getLiveRouteCounts,
  getPublicListingSlugs,
  searchListings,
} from "@/server/listings/search";
import {
  changeListingStatus,
  createListing,
  getMyListings,
  type ListingDeps,
} from "@/server/listings/service";
import { startConversation } from "@/server/messaging/service";
import {
  createParcelRequest,
  getMyParcelRequests,
  getParcelRequestForEdit,
  updateParcelRequest,
} from "@/server/parcels/service";
import { createFeeConfigVersion } from "@/server/payments/fee-config";
import type { PaymentProvider } from "@/server/payments/provider";
import {
  getCheckoutPreview,
  publishFreeListing,
  startListingCheckout,
} from "@/server/payments/service";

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

function request(overrides: Record<string, unknown> = {}) {
  return {
    originCountry: "CA",
    originCityId: 1,
    destinationCountry: "PK",
    destinationCityId: 2,
    itemName: "Clothing",
    contents: "Three winter jackets and two pairs of jeans, folded, no packaging",
    weightKg: "5",
    neededByDate: "2027-02-15",
    budget: "",
    currencyCode: "CAD",
    notes: "",
    contacts: {
      email: { enabled: true, value: "Sender@Example.com", consent: true },
      messaging: { enabled: true, value: "", consent: true },
    },
    phone: "+1 416 555 0199",
    showPhone: false,
    ...DECLARED,
    ...overrides,
  };
}

function spaceInput() {
  return {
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
  };
}

async function create(userId = "sana", overrides: Record<string, unknown> = {}) {
  const res = await createParcelRequest(deps, userId, request(overrides), NOW);
  if (!res.ok) throw new Error(JSON.stringify(res));
  return res.data;
}

async function row(id: string) {
  const [r] = await conn.db.select().from(listing).where(eq(listing.id, id));
  return r;
}

beforeAll(async () => {
  conn = createDb({ pgliteDataDir: "memory://" });
  await conn.migrate();
  deps = { db: conn.db, cipher: createCipher(deriveDevKey("test")) };
  await conn.db.insert(country).values([
    { code: "CA", name: "Canada", listingsEnabled: true },
    { code: "PK", name: "Pakistan", listingsEnabled: true },
    { code: "US", name: "United States", listingsEnabled: false },
  ]);
  await conn.db.insert(city).values([
    { id: 1, countryCode: "CA", name: "Toronto", asciiName: "Toronto", population: 2_700_000 },
    { id: 2, countryCode: "PK", name: "Karachi", asciiName: "Karachi", population: 15_000_000 },
    { id: 3, countryCode: "CA", name: "Calgary", asciiName: "Calgary", population: 1_300_000 },
    { id: 4, countryCode: "US", name: "Boston", asciiName: "Boston", population: 650_000 },
  ]);
  await conn.db.insert(currency).values([
    { code: "USD", name: "US Dollar", minorUnits: 2 },
    { code: "CAD", name: "Canadian Dollar", minorUnits: 2 },
    { code: "AED", name: "UAE Dirham", minorUnits: 2 },
  ]);
  for (const id of ["sana", "tariq", "omar"]) {
    await conn.db
      .insert(user)
      .values({ id, name: `${id} K`, email: `${id}@example.com`, emailVerified: true });
  }
  await createFeeConfigVersion(conn.db, {
    percentBp: 200,
    currencyRules: { USD: { minMinor: 200, maxMinor: 2500 } },
    createdBy: "test",
    effectiveFrom: new Date(0),
  });
});

afterAll(async () => {
  await conn.close();
});

beforeEach(async () => {
  await conn.db.delete(conversation);
  await conn.db.delete(payment);
  await conn.db.delete(listing);
  await conn.db.delete(riskRule);
  await conn.db.delete(routeRule);
});

describe("the database keeps the two kinds apart", () => {
  it("makes every existing listing luggage space, with its trip fields intact", async () => {
    const res = await createListing(deps, "tariq", spaceInput(), NOW);
    expect(res.ok).toBe(true);
    const [l] = await conn.db.select().from(listing);
    expect(l).toMatchObject({
      kind: "space",
      departureDate: "2027-02-01",
      enquiryDeadline: "2027-01-28",
      pricePerKgMinor: 1500,
      itemName: null,
      neededByDate: null,
      budgetMinor: null,
    });
    expect(asSpace(l).departureDate).toBe("2027-02-01");
  });

  it("refuses a luggage space listing without its trip fields", async () => {
    await createListing(deps, "tariq", spaceInput(), NOW);
    for (const column of ["departure_date", "enquiry_deadline", "price_per_kg_minor"]) {
      await expect(
        conn.db.execute(sql.raw(`update listing set ${column} = null where kind = 'space'`)),
        column,
      ).rejects.toThrow();
    }
    await expect(
      conn.db.execute(sql`update listing set item_name = 'x' where kind = 'space'`),
    ).rejects.toThrow();
  });

  it("refuses a parcel request without its declarations, or with a trip price", async () => {
    const { id } = await create();
    await expect(
      conn.db.execute(sql`update listing set contents_declared_at = null where id = ${id}`),
    ).rejects.toThrow();
    await expect(
      conn.db.execute(sql`update listing set description = null where id = ${id}`),
    ).rejects.toThrow();
    await expect(
      conn.db.execute(sql`update listing set price_per_kg_minor = 100 where id = ${id}`),
    ).rejects.toThrow();
    await expect(
      conn.db.execute(sql`update listing set departure_date = '2027-02-01' where id = ${id}`),
    ).rejects.toThrow();
  });
});

describe("parcel request form rules", () => {
  const errors = (overrides: Record<string, unknown>) => {
    const res = parcelRequestSchema(NOW).safeParse(request(overrides));
    return res.success
      ? {}
      : Object.fromEntries(res.error.issues.map((i) => [i.path.join("."), i.message]));
  };

  it("accepts a short, complete request, with no budget", () => {
    expect(errors({})).toEqual({});
    expect(errors({ budget: "40.50" })).toEqual({});
  });

  it("keeps the weight within PassengerParcel's own limit, not an airline's", () => {
    expect(errors({ weightKg: "32" })).toEqual({});
    expect(errors({ weightKg: "0.1" })).toEqual({});
    expect(errors({ weightKg: "32.5" }).weightKg).toMatch(
      /PassengerParcel requests can be up to 32 kg/,
    );
    expect(errors({ weightKg: "0" })).toHaveProperty("weightKg");
    expect(errors({ weightKg: "2.25" })).toHaveProperty("weightKg");
    expect(PARCEL_LIMITS.maxWeightKg).toBe(32);
  });

  it("needs a real item name and a full list of contents", () => {
    expect(errors({ itemName: "ab" })).toHaveProperty("itemName");
    expect(errors({ itemName: "x".repeat(81) })).toHaveProperty("itemName");
    expect(errors({ contents: "Clothes" }).contents).toMatch(/List everything/);
    expect(errors({ contents: "x".repeat(1001) })).toHaveProperty("contents");
  });

  it("needs a needed-by date from today to a year ahead", () => {
    expect(errors({ neededByDate: "2027-01-08" })).toHaveProperty("neededByDate");
    expect(errors({ neededByDate: "2028-03-01" })).toHaveProperty("neededByDate");
    expect(errors({ neededByDate: "2027-02-30" })).toHaveProperty("neededByDate");
    expect(errors({ neededByDate: "2027-01-10" })).toEqual({});
  });

  it("checks an optional budget, and the route", () => {
    expect(errors({ budget: "0" })).toHaveProperty("budget");
    expect(errors({ budget: "abc" })).toHaveProperty("budget");
    expect(errors({ budget: "100001" })).toHaveProperty("budget");
    expect(errors({ destinationCountry: "CA", destinationCityId: 3 })).toHaveProperty(
      "destinationCountry",
    );
  });

  it("requires every safety declaration, each on its own", () => {
    for (const key of Object.keys(PARCEL_DECLARATIONS)) {
      expect(errors({ [key]: false }), key).toHaveProperty(key);
      expect(errors({ [key]: undefined }), key).toHaveProperty(key);
    }
    expect(errors({ acceptTerms: false })).toHaveProperty("acceptTerms");
    expect(PARCEL_DECLARATIONS.unsealed).toMatch(/never give a sealed, wrapped or uninspectable/);
    expect(PARCEL_DECLARATIONS.allowInspection).toMatch(/open and inspect/);
  });

  it("needs a way to be contacted, as luggage space listings do", () => {
    expect(
      errors({
        contacts: {
          email: { enabled: false, value: "", consent: false },
          messaging: { enabled: false, value: "", consent: false },
        },
      }),
    ).toHaveProperty("contacts");
  });
});

describe("posting a parcel request", () => {
  it("goes live straight away, free, with no payment", async () => {
    const { id, slug, heldForReview } = await create();
    expect(heldForReview).toBe(false);
    expect(slug).toMatch(/^parcel-toronto-to-karachi-2027-02-15-[a-f0-9]{6}$/);
    const r = await row(id);
    expect(r).toMatchObject({
      kind: "request",
      status: "published",
      publishedAt: NOW,
      itemName: "Clothing",
      capacityKg: 5,
      neededByDate: "2027-02-15",
      departureDate: null,
      pricePerKgMinor: null,
      budgetMinor: null,
      contentsDeclaredAt: NOW,
      contentsDeclarationVersion: "parcel-contents-2026-12-19",
    });
    expect(r.expiresAt.toISOString()).toBe("2027-02-16T12:00:00.000Z");
    expect(await conn.db.select().from(payment)).toEqual([]);
    const events = await conn.db.select().from(listingEvent).where(eq(listingEvent.listingId, id));
    expect(events.map((e) => e.toStatus)).toEqual(["draft", "published"]);
  });

  it("stores the budget in minor units and contacts encrypted, hiding a private phone", async () => {
    const { id } = await create("sana", { budget: "40.50" });
    expect((await row(id)).budgetMinor).toBe(4050);
    const contacts = await conn.db
      .select()
      .from(listingContact)
      .where(eq(listingContact.listingId, id));
    expect(contacts.map((c) => c.method).sort()).toEqual(["email", "messaging"]);
    expect(contacts.find((c) => c.method === "email")?.valueEncrypted).not.toContain("example");
    expect((await row(id)).privatePhoneEncrypted).toBeTruthy();
  });

  it("holds a request for review when a risk rule matches its item or contents", async () => {
    await conn.db.insert(riskRule).values({ kind: "keyword", value: "medicine", enabled: true });
    const byName = await create("sana", { itemName: "Medicine" });
    expect(byName.heldForReview).toBe(true);
    expect(await row(byName.id)).toMatchObject({
      status: "pending_moderation",
      riskFlags: ["keyword:medicine"],
    });
    await conn.db.insert(riskRule).values({ kind: "route", value: "CA-PK", enabled: true });
    const byRoute = await create("omar");
    expect(byRoute.heldForReview).toBe(true);
  });

  it("treats a double click as one request", async () => {
    const first = await create();
    const again = await create();
    expect(again).toEqual(first);
    expect(await conn.db.select().from(listing)).toHaveLength(1);
  });

  it("limits open requests per person, separately from luggage space listings", async () => {
    for (let i = 0; i < PARCEL_LIMITS.maxOpenRequestsPerUser; i++) {
      await create("sana", { weightKg: String(i + 1) });
    }
    const over = await createParcelRequest(deps, "sana", request({ weightKg: "20" }), NOW);
    expect(over).toMatchObject({ ok: false, formError: expect.stringMatching(/up to 10 open/) });
    // Requests don't use up the luggage space allowance.
    expect((await createListing(deps, "sana", spaceInput(), NOW)).ok).toBe(true);
  });

  it("refuses closed routes, cities in the wrong country and unsupported currencies", async () => {
    const closed = await createParcelRequest(
      deps,
      "sana",
      request({ destinationCountry: "US", destinationCityId: 4 }),
      NOW,
    );
    expect(closed.ok).toBe(false);
    const wrongCity = await createParcelRequest(deps, "sana", request({ originCityId: 2 }), NOW);
    expect(wrongCity).toMatchObject({ fieldErrors: { originCityId: expect.any(String) } });
    const aed = await createParcelRequest(deps, "sana", request({ currencyCode: "AED" }), NOW);
    expect(aed).toMatchObject({ fieldErrors: { currencyCode: expect.any(String) } });
    await conn.db
      .insert(routeRule)
      .values({ originCountry: "CA", destinationCountry: "PK", status: "disabled" });
    expect((await createParcelRequest(deps, "sana", request(), NOW)).ok).toBe(false);
    expect(await conn.db.select().from(listing)).toEqual([]);
  });
});

describe("parcel requests are never charged", () => {
  const provider: PaymentProvider = {
    name: "fake",
    async createCheckout() {
      throw new Error("must not be called");
    },
    async cancelCheckout() {},
    async retrieveCheckout() {
      return null;
    },
    async refund() {
      throw new Error("must not be called");
    },
  };

  it("has no checkout, preview or free-publish path", async () => {
    const { id } = await create();
    await conn.db.update(listing).set({ status: "draft" }).where(eq(listing.id, id));
    expect(await getCheckoutPreview(conn.db, "sana", id, NOW)).toBeNull();
    const checkout = await startListingCheckout(
      { db: conn.db, provider, siteUrl: "https://example.test" },
      { id: "sana", email: "sana@example.com" },
      id,
      NOW,
    );
    expect(checkout.ok).toBe(false);
    expect((await publishFreeListing(conn.db, "sana", id, { endsAt: null }, NOW)).ok).toBe(false);
    expect(await conn.db.select().from(payment)).toEqual([]);
  });
});

describe("luggage space pages and searches are unchanged", () => {
  it("never show parcel requests", async () => {
    const space = await createListing(deps, "tariq", spaceInput(), NOW);
    if (!space.ok) throw new Error("setup");
    await conn.db
      .update(listing)
      .set({ status: "published", publishedAt: NOW })
      .where(eq(listing.id, space.data.id));
    const req = await create();

    const results = await searchListings(
      conn.db,
      { sort: "soonest", page: 1 },
      { now: NOW, includeDemo: false },
    );
    expect(results.listings.map((l) => l.id)).toEqual([space.data.id]);
    expect(await getListingBySlug(conn.db, req.slug, { now: NOW, includeDemo: false })).toBeNull();
    expect((await getPublicListingSlugs(conn.db, NOW)).map((s) => s.slug)).not.toContain(req.slug);
    expect(await getLiveRouteCounts(conn.db, { now: NOW, includeDemo: false })).toEqual([
      expect.objectContaining({ from: "CA", to: "PK", live: 1 }),
    ]);
    expect((await getMyListings(conn.db, "sana", NOW)).map((l) => l.id)).toEqual([]);
  });
});

describe("contact, messaging and status changes work as for luggage space", () => {
  it("reveals contacts of a live request, never the hidden phone", async () => {
    const { id } = await create();
    const res = await revealContacts(
      deps,
      { listingId: id, viewerHash: "viewer-1", routeLabel: "CA-PK" },
      NOW,
    );
    expect(res).toMatchObject({ ok: true });
    if (!res.ok) return;
    const values = JSON.stringify(res);
    expect(values).toContain("sender@example.com");
    expect(values).not.toContain("416");
  });

  it("lets a traveller message the sender, with a clear thread title", async () => {
    const { id } = await create();
    const res = await startConversation(
      conn.db,
      { userId: "tariq", listingId: id, body: "I fly to Karachi on 10 February. Happy to help." },
      NOW,
    );
    expect(res).toMatchObject({ ok: true, recipientId: "sana" });
    const [c] = await conn.db.select().from(conversation);
    expect(c.listingLabel).toBe("Parcel request: Clothing, Toronto → Karachi, by 15 Feb 2027");
  });

  it("can be paused, resumed and removed by its owner only", async () => {
    const { id } = await create();
    const change = (to: "paused" | "published" | "removed_by_publisher", ownerId = "sana") =>
      changeListingStatus(
        conn.db,
        { listingId: id, to, actor: "publisher", actorId: ownerId, ownerId },
        NOW,
      );
    expect((await change("paused", "tariq")).ok).toBe(false);
    expect((await change("paused")).ok).toBe(true);
    expect((await change("published")).ok).toBe(true);
    expect((await change("removed_by_publisher")).ok).toBe(true);
    expect((await row(id)).status).toBe("removed_by_publisher");
  });
});

describe("editing a parcel request", () => {
  it("returns the owner's values, with declarations to confirm again", async () => {
    const { id } = await create("sana", { budget: "40" });
    expect(await getParcelRequestForEdit(deps, "tariq", id)).toBeNull();
    const edit = await getParcelRequestForEdit(deps, "sana", id);
    expect(edit?.values).toMatchObject({
      itemName: "Clothing",
      weightKg: 5,
      neededByDate: "2027-02-15",
      budget: "40",
      phone: "+14165550199",
      showPhone: false,
    });
    expect(edit?.values).not.toHaveProperty("unsealed");
  });

  it("saves changes, and holds a live request whose new text matches a risk rule", async () => {
    const { id } = await create();
    const later = new Date(NOW.getTime() + 3_600_000);
    expect(await updateParcelRequest(deps, "sana", id, request({ weightKg: "6" }), later)).toEqual({
      ok: true,
      data: { heldForReview: false },
    });
    expect(await row(id)).toMatchObject({
      capacityKg: 6,
      status: "published",
      contentsDeclaredAt: later,
    });

    await conn.db.insert(riskRule).values({ kind: "keyword", value: "gold", enabled: true });
    const risky = await updateParcelRequest(
      deps,
      "sana",
      id,
      request({ contents: "Two gold bracelets in a small cloth pouch, open" }),
      later,
    );
    expect(risky).toEqual({ ok: true, data: { heldForReview: true } });
    expect((await row(id)).status).toBe("pending_moderation");
  });

  it("refuses edits by others, to luggage space listings, or without the declarations", async () => {
    const { id } = await create();
    expect((await updateParcelRequest(deps, "tariq", id, request(), NOW)).ok).toBe(false);
    expect(
      (await updateParcelRequest(deps, "sana", id, request({ unsealed: false }), NOW)).ok,
    ).toBe(false);
    const space = await createListing(deps, "sana", spaceInput(), NOW);
    if (!space.ok) throw new Error("setup");
    expect((await updateParcelRequest(deps, "sana", space.data.id, request(), NOW)).ok).toBe(false);
  });

  it("lists the owner's requests, soonest needed first", async () => {
    await create("sana", { neededByDate: "2027-03-01" });
    await create("sana", { neededByDate: "2027-02-01", weightKg: "2" });
    const mine = await getMyParcelRequests(conn.db, "sana", NOW);
    expect(mine.map((r) => r.neededByDate)).toEqual(["2027-02-01", "2027-03-01"]);
    expect(mine[0]).toMatchObject({
      itemName: "Clothing",
      originCity: "Toronto",
      status: "published",
    });
  });
});
