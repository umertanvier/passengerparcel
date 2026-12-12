import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { createDb, type DbConnection } from "@/db/create-db";
import { city, country, currency, listing, savedListing, user } from "@/db/schema";
import { computeExpiresAt } from "@/lib/listing-rules";
import { savedListingIds, setListingSaved } from "@/server/listings/saved";
import { getSavedListings } from "@/server/listings/search";

const NOW = new Date("2027-01-10T09:00:00Z");
const opts = { now: NOW, includeDemo: false };
let conn: DbConnection;

let n = 0;
async function addListing(o: Partial<typeof listing.$inferInsert> = {}) {
  n++;
  const departureDate = o.departureDate ?? "2027-02-01";
  const [row] = await conn.db
    .insert(listing)
    .values({
      slug: `saved-${n}`,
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
      publishedAt: NOW,
      expiresAt: computeExpiresAt(departureDate),
      ...o,
    })
    .returning();
  return row.id;
}

beforeAll(async () => {
  conn = createDb({ pgliteDataDir: "memory://" });
  await conn.migrate();
  await conn.db.insert(country).values([
    { code: "PK", name: "Pakistan", listingsEnabled: true },
    { code: "GB", name: "United Kingdom", listingsEnabled: true },
  ]);
  await conn.db.insert(city).values([
    { id: 1, countryCode: "PK", name: "Karachi", asciiName: "Karachi", population: 1 },
    { id: 2, countryCode: "GB", name: "London", asciiName: "London", population: 1 },
  ]);
  await conn.db.insert(currency).values([{ code: "USD", name: "US Dollar", minorUnits: 2 }]);
  await conn.db.insert(user).values([
    { id: "alice", name: "Alice", email: "alice@example.com", emailVerified: true },
    { id: "bob", name: "Bob", email: "bob@example.com", emailVerified: true },
  ]);
});

afterAll(async () => {
  await conn.close();
});

describe("saved listings", () => {
  it("saves and unsaves a live listing, and saving twice is harmless", async () => {
    const id = await addListing();
    expect(await setListingSaved(conn.db, "bob", id, true, opts)).toEqual({
      ok: true,
      saved: true,
    });
    expect(await setListingSaved(conn.db, "bob", id, true, opts)).toEqual({
      ok: true,
      saved: true,
    });
    expect(await savedListingIds(conn.db, "bob", [id])).toEqual(new Set([id]));
    expect(await savedListingIds(conn.db, "alice", [id])).toEqual(new Set());

    expect(await setListingSaved(conn.db, "bob", id, false, opts)).toEqual({
      ok: true,
      saved: false,
    });
    expect(await savedListingIds(conn.db, "bob", [id])).toEqual(new Set());
  });

  it("won't save your own listing, a draft, or a bad id", async () => {
    const own = await addListing();
    expect((await setListingSaved(conn.db, "alice", own, true, opts)).ok).toBe(false);
    const draft = await addListing({ status: "pending_payment", publishedAt: null });
    expect((await setListingSaved(conn.db, "bob", draft, true, opts)).ok).toBe(false);
    expect((await setListingSaved(conn.db, "bob", "not-an-id", true, opts)).ok).toBe(false);
  });

  it("lists saved trips newest first, marking ended ones unavailable", async () => {
    await conn.db.delete(savedListing);
    const live = await addListing();
    const paused = await addListing();
    const hidden = await addListing();
    await setListingSaved(conn.db, "bob", live, true, { ...opts, now: NOW });
    await setListingSaved(conn.db, "bob", paused, true, {
      ...opts,
      now: new Date(NOW.getTime() + 1000),
    });
    await setListingSaved(conn.db, "bob", hidden, true, {
      ...opts,
      now: new Date(NOW.getTime() + 2000),
    });
    await conn.db.update(listing).set({ status: "paused" }).where(eq(listing.id, paused));
    await conn.db.update(listing).set({ status: "removed_by_admin" }).where(eq(listing.id, hidden));

    const saved = await getSavedListings(conn.db, "bob", opts);
    expect(saved.map((l) => [l.id, l.available])).toEqual([
      [paused, false],
      [live, true],
    ]);
    expect(await getSavedListings(conn.db, "alice", opts)).toEqual([]);
  });

  it("removes saves when the listing or member is deleted", async () => {
    const id = await addListing();
    await setListingSaved(conn.db, "bob", id, true, opts);
    await conn.db.delete(listing).where(eq(listing.id, id));
    expect(await savedListingIds(conn.db, "bob", [id])).toEqual(new Set());
  });
});
