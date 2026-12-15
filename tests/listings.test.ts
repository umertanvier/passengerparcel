import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { eq, sql } from "drizzle-orm";
import { createDb, type DbConnection } from "@/db/create-db";
import {
  city,
  country,
  currency,
  listing,
  listingContact,
  listingEvent,
  routeRule,
  user,
} from "@/db/schema";
import { revealContacts } from "@/server/listings/contact";
import { createCipher, deriveDevKey } from "@/server/listings/crypto";
import { getListingBySlug } from "@/server/listings/search";
import {
  changeListingStatus,
  createListing,
  getListingForEdit,
  getMyListings,
  isRouteAllowed,
  searchCities,
  updateListing,
  type ListingDeps,
} from "@/server/listings/service";
import { LISTING_LIMITS } from "@/lib/listing-rules";

const NOW = new Date("2027-01-10T09:00:00Z");
let conn: DbConnection;
let deps: ListingDeps;

function input(overrides: Record<string, unknown> = {}) {
  return {
    originCountry: "GB",
    originCityId: 1,
    destinationCountry: "NG",
    destinationCityId: 2,
    departureDate: "2027-02-01",
    enquiryDeadline: "2027-01-28",
    capacityKg: "10",
    pricePerKg: "15.50",
    currencyCode: "USD",
    contacts: {
      email: { enabled: true, value: "Traveller@Example.com", consent: true },
      messaging: { enabled: false, value: "", consent: false },
    },
    phone: "+44 7911 123456",
    showPhone: true,
    acceptTerms: true,
    ...overrides,
  };
}

async function addUser(id: string) {
  await conn.db
    .insert(user)
    .values({ id, name: id, email: `${id}@example.com`, emailVerified: true });
}

beforeAll(async () => {
  conn = createDb({ pgliteDataDir: "memory://" });
  await conn.migrate();
  deps = { db: conn.db, cipher: createCipher(deriveDevKey("test")) };
  await conn.db.insert(country).values([
    { code: "GB", name: "United Kingdom", listingsEnabled: true },
    { code: "NG", name: "Nigeria", listingsEnabled: true },
    { code: "US", name: "United States", listingsEnabled: false },
  ]);
  await conn.db.insert(city).values([
    { id: 1, countryCode: "GB", name: "London", asciiName: "London", population: 9_000_000 },
    { id: 2, countryCode: "NG", name: "Lagos", asciiName: "Lagos", population: 15_000_000 },
    { id: 3, countryCode: "US", name: "New York", asciiName: "New York", population: 8_000_000 },
    { id: 4, countryCode: "GB", name: "Manchester", asciiName: "Manchester", population: 550_000 },
    { id: 5, countryCode: "GB", name: "Londonderry", asciiName: "Londonderry", population: 85_000 },
  ]);
  await conn.db.insert(currency).values([
    { code: "USD", name: "US Dollar", minorUnits: 2 },
    { code: "CAD", name: "Canadian Dollar", minorUnits: 2 },
    { code: "GBP", name: "Pound Sterling", minorUnits: 2 },
    { code: "AED", name: "UAE Dirham", minorUnits: 2 },
    { code: "JPY", name: "Yen", minorUnits: 0 },
  ]);
  await addUser("alice");
  await addUser("bob");
});

afterAll(async () => {
  await conn.close();
});

beforeEach(async () => {
  await conn.db.delete(listing);
  await conn.db.delete(routeRule);
});

describe("createListing", () => {
  it("creates a listing awaiting payment and stores price in minor units", async () => {
    const res = await createListing(deps, "alice", input(), NOW);
    expect(res.ok).toBe(true);
    const [row] = await conn.db.select().from(listing);
    expect(row.status).toBe("pending_payment");
    expect(row.pricePerKgMinor).toBe(1550);
    expect(row.capacityKg).toBe(10);
    expect(row.slug).toMatch(/^london-to-lagos-2027-02-01-[a-f0-9]{6}$/);
    expect(row.expiresAt.toISOString()).toBe("2027-02-02T12:00:00.000Z");
    const events = await conn.db.select().from(listingEvent);
    expect(events).toHaveLength(1);
  });

  it("treats the same trip saved again moments later as one save", async () => {
    const first = await createListing(deps, "alice", input(), NOW);
    // Rows are stamped by the database clock, so pin this one to the test's clock.
    await conn.db.update(listing).set({ createdAt: NOW });
    const again = await createListing(deps, "alice", input(), new Date(NOW.getTime() + 5_000));
    expect(again).toEqual(first);
    expect(await conn.db.select().from(listing)).toHaveLength(1);

    // A different trip, another person, or a later save is a new listing.
    await createListing(deps, "alice", input({ capacityKg: "11" }), NOW);
    await createListing(deps, "bob", input(), NOW);
    await createListing(deps, "alice", input(), new Date(NOW.getTime() + 120_000));
    expect(await conn.db.select().from(listing)).toHaveLength(4);
  });

  it("stores contact details encrypted, separately from the listing", async () => {
    await createListing(deps, "alice", input(), NOW);
    const contacts = await conn.db.select().from(listingContact);
    expect(contacts.map((c) => c.method).sort()).toEqual(["email", "phone"]);
    for (const c of contacts) {
      expect(c.valueEncrypted).not.toContain("7911123456");
      expect(c.valueEncrypted).not.toContain("example.com");
      expect(c.consentedAt).toBeInstanceOf(Date);
    }
    const values = contacts.map((c) => deps.cipher.decrypt(c.valueEncrypted!)).sort();
    expect(values).toEqual(["+447911123456", "traveller@example.com"]);
  });

  it("rejects routes involving a country that isn't enabled", async () => {
    const res = await createListing(
      deps,
      "alice",
      input({ destinationCountry: "US", destinationCityId: 3 }),
      NOW,
    );
    expect(res).toMatchObject({ ok: false, formError: expect.stringMatching(/route/) });
  });

  it("honours route rules over country settings", async () => {
    await conn.db
      .insert(routeRule)
      .values({ originCountry: "GB", destinationCountry: "NG", status: "disabled" });
    expect(await isRouteAllowed(conn.db, "GB", "NG")).toBe(false);
    expect(await isRouteAllowed(conn.db, "NG", "GB")).toBe(true); // other direction unaffected

    await conn.db
      .insert(routeRule)
      .values({ originCountry: "GB", destinationCountry: "US", status: "enabled" });
    expect(await isRouteAllowed(conn.db, "GB", "US")).toBe(true);
  });

  it("rejects a city that doesn't belong to the chosen country", async () => {
    const res = await createListing(deps, "alice", input({ originCityId: 3 }), NOW); // New York ≠ GB
    expect(res).toMatchObject({ ok: false, fieldErrors: { originCityId: expect.any(String) } });
  });

  it("accepts US dollars, Canadian dollars and British pounds only, with at most two decimals", async () => {
    const create = (over: Record<string, unknown>) =>
      createListing(deps, "alice", input(over), NOW);
    expect(await create({ currencyCode: "CAD", pricePerKg: "12.505" })).toMatchObject({
      ok: false,
      fieldErrors: { pricePerKg: expect.any(String) },
    });
    for (const code of ["JPY", "AED"]) {
      expect(await create({ currencyCode: code, pricePerKg: "1500" })).toMatchObject({
        ok: false,
        fieldErrors: { currencyCode: expect.stringMatching(/British pounds/) },
      });
    }
    const gbp = await create({ currencyCode: "GBP", pricePerKg: "9.75" });
    if (!gbp.ok) throw new Error(JSON.stringify(gbp));
    const [pounds] = await conn.db.select().from(listing).where(eq(listing.id, gbp.data.id));
    expect(pounds).toMatchObject({ currencyCode: "GBP", pricePerKgMinor: 975 });
    const res = await create({ currencyCode: "CAD", pricePerKg: "12.50" });
    if (!res.ok) throw new Error(JSON.stringify(res));
    const [row] = await conn.db.select().from(listing).where(eq(listing.id, res.data.id));
    expect(row).toMatchObject({ currencyCode: "CAD", pricePerKgMinor: 1250 });
  });

  it("keeps the currency of a live listing from before, and never converts it", async () => {
    const res = await createListing(deps, "alice", input(), NOW);
    if (!res.ok) throw new Error(JSON.stringify(res));
    const old = { currencyCode: "JPY", pricePerKg: "1500" };
    await conn.db
      .update(listing)
      .set({ currencyCode: "JPY", pricePerKgMinor: 1500, status: "published" })
      .where(eq(listing.id, res.data.id));
    const edit = (over: Record<string, unknown>) =>
      updateListing(deps, "alice", res.data.id, input(over), NOW);
    expect(await edit({ ...old, description: "Updated details" })).toMatchObject({ ok: true });
    expect((await edit({ currencyCode: "USD", pricePerKg: "15" })).ok).toBe(false);
    const row = () => conn.db.select().from(listing).where(eq(listing.id, res.data.id));
    expect((await row())[0]).toMatchObject({ currencyCode: "JPY", pricePerKgMinor: 1500 });
    // Not published yet: it has to be priced in a currency we use now.
    await conn.db
      .update(listing)
      .set({ status: "pending_payment" })
      .where(eq(listing.id, res.data.id));
    expect((await edit(old)).ok).toBe(false);
    expect((await edit({ currencyCode: "CAD", pricePerKg: "15" })).ok).toBe(true);
  });

  it("limits how many open listings a user can have", async () => {
    for (let i = 0; i < LISTING_LIMITS.maxOpenListingsPerUser; i++) {
      expect((await createListing(deps, "alice", input(), NOW)).ok).toBe(true);
    }
    const res = await createListing(deps, "alice", input(), NOW);
    expect(res).toMatchObject({ ok: false, formError: expect.stringMatching(/up to/) });
  });
});

describe("phone number on a listing", () => {
  const NUMBER = "+447911123456";
  const create = async (o: Record<string, unknown>) => {
    const res = await createListing(deps, "alice", input(o), NOW);
    if (!res.ok) throw new Error(JSON.stringify(res));
    await conn.db
      .update(listing)
      .set({ status: "published", publishedAt: NOW })
      .where(eq(listing.id, res.data.id));
    return res.data.id;
  };
  /** Everything another person can get: search results, the listing page and the reveal. */
  const publicView = async (id: string) => {
    const [{ slug }] = await conn.db.select().from(listing).where(eq(listing.id, id));
    const revealed = await revealContacts(
      deps,
      { listingId: id, viewerHash: "visitor", routeLabel: "London to Lagos" },
      NOW,
    );
    const page = await getListingBySlug(conn.db, slug, {
      now: NOW,
      viewerId: "bob",
      includeDemo: true,
    });
    expect(page).not.toBeNull();
    return { revealed, page, all: JSON.stringify({ revealed, page }) };
  };
  const expectHidden = async (id: string) => {
    const { page, all } = await publicView(id);
    expect(page?.contactMethods).not.toContain("phone");
    expect(all).not.toMatch(/7911|rivatePhone|private_phone/);
    const [row] = await conn.db.select().from(listing).where(eq(listing.id, id));
    if (row.privatePhoneEncrypted) expect(all).not.toContain(row.privatePhoneEncrypted);
  };

  it("isn't needed to create a listing", async () => {
    const id = await create({ phone: "", showPhone: false });
    await expectHidden(id);
    const edit = await getListingForEdit(deps, "alice", id);
    expect(edit?.values).toMatchObject({ phone: "", showPhone: false });
  });

  it("stays hidden from everyone else by default, encrypted, but visible to its owner", async () => {
    const id = await create({ showPhone: undefined });
    await expectHidden(id);
    const [row] = await conn.db.select().from(listing).where(eq(listing.id, id));
    expect(row.privatePhoneEncrypted).not.toContain("7911");
    const edit = await getListingForEdit(deps, "alice", id);
    expect(edit?.values).toMatchObject({ phone: NUMBER, showPhone: false });
    expect(await getListingForEdit(deps, "bob", id)).toBeNull();
  });

  it("is shown when the owner turns display on, without any verification", async () => {
    const id = await create({ showPhone: true });
    const { revealed, page } = await publicView(id);
    expect(page?.contactMethods).toEqual(["phone", "email"]);
    expect(revealed).toMatchObject({
      ok: true,
      contacts: [{ method: "phone", href: `tel:${NUMBER}` }, { method: "email" }],
    });
  });

  it("can be shown, hidden and removed later by editing a live listing", async () => {
    const id = await create({ showPhone: false });
    const edit = (o: Record<string, unknown>) => updateListing(deps, "alice", id, input(o), NOW);

    expect((await edit({ showPhone: true })).ok).toBe(true);
    expect((await publicView(id)).page?.contactMethods).toContain("phone");
    const [shown] = await conn.db.select().from(listing).where(eq(listing.id, id));
    expect(shown.privatePhoneEncrypted).toBeNull();

    expect((await edit({ showPhone: false })).ok).toBe(true);
    await expectHidden(id);

    expect((await edit({ phone: "", showPhone: false })).ok).toBe(true);
    const [row] = await conn.db.select().from(listing).where(eq(listing.id, id));
    expect(row.privatePhoneEncrypted).toBeNull();
    const contacts = await conn.db.select().from(listingContact);
    expect(contacts.map((c) => c.method)).toEqual(["email"]);
  });

  it("keeps showing a WhatsApp number from an older listing, as the phone number", async () => {
    const id = await create({ phone: "" });
    await conn.db.insert(listingContact).values({
      listingId: id,
      method: "whatsapp",
      valueEncrypted: deps.cipher.encrypt(NUMBER),
      consentedAt: NOW,
      consentVersion: "old",
    });
    const migration = readFileSync("drizzle/0012_listing_private_phone.sql", "utf8");
    await conn.db.execute(sql.raw(migration.split("--> statement-breakpoint")[1]));
    expect((await publicView(id)).page?.contactMethods).toEqual(["phone", "email"]);
    const edit = await getListingForEdit(deps, "alice", id);
    expect(edit?.values).toMatchObject({ phone: NUMBER, showPhone: true });
  });
});

describe("ownership, editing and status", () => {
  async function created() {
    const res = await createListing(deps, "alice", input(), NOW);
    if (!res.ok) throw new Error(res.formError);
    return res.data.id;
  }

  it("other users can't read, edit or change someone else's listing", async () => {
    const id = await created();
    expect(await getListingForEdit(deps, "bob", id)).toBeNull();
    expect((await updateListing(deps, "bob", id, input(), NOW)).ok).toBe(false);
    expect(
      (
        await changeListingStatus(conn.db, {
          listingId: id,
          to: "removed_by_publisher",
          actor: "publisher",
          actorId: "bob",
          ownerId: "bob",
        })
      ).ok,
    ).toBe(false);
    expect(await getMyListings(conn.db, "bob", NOW)).toHaveLength(0);
  });

  it("returns decrypted contact details to the owner for editing", async () => {
    const id = await created();
    const edit = await getListingForEdit(deps, "alice", id);
    expect(edit?.values.phone).toBe("+447911123456");
    expect(edit?.values.pricePerKg).toBe("15.5");
  });

  it("allows full edits before payment", async () => {
    const id = await created();
    const res = await updateListing(
      deps,
      "alice",
      id,
      input({ originCityId: 4, pricePerKg: "20" }),
      NOW,
    );
    expect(res.ok).toBe(true);
    const [row] = await conn.db.select().from(listing).where(eq(listing.id, id));
    expect(row.originCityId).toBe(4);
    expect(row.pricePerKgMinor).toBe(2000);
  });

  it("publishers can't publish without payment, but the system can", async () => {
    const id = await created();
    const asPublisher = await changeListingStatus(conn.db, {
      listingId: id,
      to: "published",
      actor: "publisher",
      actorId: "alice",
      ownerId: "alice",
    });
    expect(asPublisher.ok).toBe(false);
    const asSystem = await changeListingStatus(
      conn.db,
      { listingId: id, to: "published", actor: "system", actorId: null },
      NOW,
    );
    expect(asSystem.ok).toBe(true);
    const [row] = await conn.db.select().from(listing).where(eq(listing.id, id));
    expect(row.status).toBe("published");
    expect(row.publishedAt).toEqual(NOW);
  });

  it("locks route, date, capacity and price after publishing, but allows other edits", async () => {
    const id = await created();
    await changeListingStatus(
      conn.db,
      { listingId: id, to: "published", actor: "system", actorId: null },
      NOW,
    );

    const core = await updateListing(deps, "alice", id, input({ capacityKg: "20" }), NOW);
    expect(core).toMatchObject({ ok: false, formError: expect.stringMatching(/can’t be changed/) });

    const minor = await updateListing(
      deps,
      "alice",
      id,
      input({ airlineName: "Example Air", description: "Window seat person." }),
      NOW,
    );
    expect(minor.ok).toBe(true);
  });

  it("pause, resume and remove follow the rules and are audited", async () => {
    const id = await created();
    await changeListingStatus(
      conn.db,
      { listingId: id, to: "published", actor: "system", actorId: null },
      NOW,
    );
    const step = (to: "paused" | "published" | "removed_by_publisher") =>
      changeListingStatus(
        conn.db,
        { listingId: id, to, actor: "publisher", actorId: "alice", ownerId: "alice" },
        NOW,
      );

    expect((await step("paused")).ok).toBe(true);
    expect((await step("published")).ok).toBe(true);
    expect((await step("removed_by_publisher")).ok).toBe(true);
    expect((await step("published")).ok).toBe(false); // removed is final for publishers

    const events = await conn.db.select().from(listingEvent).where(eq(listingEvent.listingId, id));
    expect(events.map((e) => e.toStatus)).toEqual([
      "pending_payment",
      "published",
      "paused",
      "published",
      "removed_by_publisher",
    ]);
  });

  it("shows listings past their departure as expired", async () => {
    await created();
    const later = new Date("2027-02-03T00:00:00Z");
    const [mine] = await getMyListings(conn.db, "alice", later);
    expect(mine.status).toBe("expired");
  });
});

describe("city search", () => {
  it("finds cities by prefix within a country, largest first", async () => {
    const results = await searchCities(conn.db, "GB", "lon");
    expect(results.map((r) => r.name)).toEqual(["London", "Londonderry"]);
  });

  it("treats SQL wildcard characters literally", async () => {
    expect(await searchCities(conn.db, "GB", "%")).toEqual([]);
  });
});
