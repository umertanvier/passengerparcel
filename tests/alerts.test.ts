import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { createDb, type DbConnection } from "@/db/create-db";
import { alertMatch, city, country, currency, listing, savedSearch, user } from "@/db/schema";
import type { EmailMessage } from "@/server/email/templates";
import { createCipher, deriveDevKey } from "@/server/listings/crypto";
import { createListing } from "@/server/listings/service";
import {
  alertForNewListing,
  applyUnsubscribe,
  createSavedSearch,
  datesHavePassed,
  deleteSavedSearch,
  describeFilters,
  listSavedSearches,
  matchListing,
  MAX_SAVED_SEARCHES,
  normaliseSavedFilters,
  runAlertsJob,
  sendPendingAlerts,
  setSavedSearchPaused,
  updateSavedSearch,
  withFlexDates,
  type AlertDeps,
} from "@/server/alerts/service";
import { signUnsubscribe, verifyUnsubscribe } from "@/server/alerts/tokens";

const NOW = new Date("2027-01-10T09:00:00Z");
const HOUR = 60 * 60 * 1000;
let conn: DbConnection;
let outbox: EmailMessage[];
let failSends = false;

function deps(): AlertDeps {
  return {
    db: conn.db,
    siteUrl: "https://passengerparcel.test",
    secret: "test-secret",
    send: async (m) => {
      if (failSends) throw new Error("smtp down");
      outbox.push(m);
    },
  };
}

function listingInput(overrides: Record<string, unknown> = {}) {
  return {
    originCountry: "GB",
    originCityId: 1,
    destinationCountry: "NG",
    destinationCityId: 2,
    departureDate: "2027-02-01",
    enquiryDeadline: "2027-01-28",
    capacityKg: "10",
    pricePerKg: "15",
    currencyCode: "USD",
    contacts: {
      whatsapp: { enabled: false, value: "", consent: false },
      email: { enabled: true, value: "bob@example.com", consent: true },
      phone: { enabled: false, value: "", consent: false },
      messaging: { enabled: false, value: "", consent: false },
    },
    acceptTerms: true,
    ...overrides,
  };
}

/** Creates a listing and publishes it (as a successful payment would). */
async function publish(
  overrides: Record<string, unknown> = {},
  opts: { owner?: string; publishedAt?: Date; demo?: boolean } = {},
) {
  const cipher = createCipher(deriveDevKey("test"));
  const res = await createListing(
    { db: conn.db, cipher },
    opts.owner ?? "bob",
    listingInput(overrides),
    NOW,
  );
  if (!res.ok) throw new Error(JSON.stringify(res));
  await conn.db
    .update(listing)
    .set({ status: "published", publishedAt: opts.publishedAt ?? NOW, isDemo: opts.demo ?? false })
    .where(eq(listing.id, res.data.id));
  return res.data.id;
}

async function save(
  filters: Record<string, unknown>,
  extra: Record<string, unknown> = {},
  owner = "alice",
) {
  const res = await createSavedSearch(conn.db, owner, { filters, ...extra });
  if (!res.ok) throw new Error(JSON.stringify(res));
  return res.id;
}

const matchesFor = (searchId: string) =>
  conn.db.select().from(alertMatch).where(eq(alertMatch.savedSearchId, searchId));

beforeAll(async () => {
  conn = createDb({ pgliteDataDir: "memory://" });
  await conn.migrate();
  await conn.db.insert(country).values([
    { code: "GB", name: "United Kingdom", listingsEnabled: true },
    { code: "NG", name: "Nigeria", listingsEnabled: true },
    { code: "PK", name: "Pakistan", listingsEnabled: true },
  ]);
  await conn.db.insert(city).values([
    { id: 1, countryCode: "GB", name: "London", asciiName: "London", population: 9_000_000 },
    { id: 2, countryCode: "NG", name: "Lagos", asciiName: "Lagos", population: 15_000_000 },
    { id: 3, countryCode: "PK", name: "Karachi", asciiName: "Karachi", population: 14_000_000 },
  ]);
  await conn.db.insert(currency).values([
    { code: "USD", name: "US Dollar", minorUnits: 2 },
    { code: "GBP", name: "Pound Sterling", minorUnits: 2 },
  ]);
  for (const id of ["alice", "bob", "carol"]) {
    await conn.db
      .insert(user)
      .values({ id, name: id, email: `${id}@example.com`, emailVerified: id !== "carol" });
  }
});

afterAll(async () => {
  await conn.close();
});

beforeEach(async () => {
  outbox = [];
  failSends = false;
  await conn.db.delete(savedSearch);
  await conn.db.delete(listing);
});

describe("filters", () => {
  it("cleans saved filters like the search page, dropping sort, page and junk", () => {
    expect(
      normaliseSavedFilters({
        from: "  London ",
        to: "Nigeria",
        sort: "price_low",
        page: "3",
        minKg: "abc",
        date: "2027-02-30",
        currency: "usd",
        evil: "<script>",
      }),
    ).toEqual({ from: "London", to: "Nigeria", currency: "USD" });
  });

  it("widens dates for flexible searches", () => {
    expect(withFlexDates({ date: "2027-02-01" }, 3)).toEqual({
      after: "2027-01-29",
      before: "2027-02-04",
    });
    expect(withFlexDates({ after: "2027-02-01" }, 3)).toEqual({
      after: "2027-01-29",
      before: undefined,
    });
    expect(withFlexDates({ date: "2027-02-01" }, 0)).toEqual({ date: "2027-02-01" });
  });

  it("describes searches in plain language", () => {
    expect(
      describeFilters(
        {
          from: "Karachi",
          to: "UK",
          date: "2027-01-20",
          minKg: 5,
          currency: "GBP",
          maxPrice: "10",
        },
        3,
      ),
    ).toBe("From Karachi · To UK · 20 Jan 2027 (±3 days) · 5+ kg · Up to GBP 10 per kg");
    expect(describeFilters({ to: "Lagos" })).toBe("From anywhere · To Lagos · Any date");
  });

  it("knows when a search's dates have passed", () => {
    expect(datesHavePassed({ date: "2027-01-05" }, 0, "2027-01-10")).toBe(true);
    expect(datesHavePassed({ date: "2027-01-08" }, 3, "2027-01-10")).toBe(false);
    expect(datesHavePassed({ after: "2026-01-01" }, 0, "2027-01-10")).toBe(false);
  });
});

describe("managing saved searches", () => {
  it("saves a search with a default name", async () => {
    const id = await save({ from: "London", to: "Nigeria" });
    const [row] = await listSavedSearches(conn.db, "alice");
    expect(row).toMatchObject({
      id,
      name: "London → Nigeria",
      frequency: "instant",
      flexDays: 0,
      matches: 0,
    });
  });

  it("needs a from or to place", async () => {
    const res = await createSavedSearch(conn.db, "alice", { filters: { minKg: 5 } });
    expect(res).toMatchObject({ ok: false, formError: expect.stringMatching(/from or to/) });
  });

  it("rejects unsupported options", async () => {
    const res = await createSavedSearch(conn.db, "alice", {
      filters: { to: "Lagos" },
      flexDays: 10,
    });
    expect(res.ok).toBe(false);
  });

  it("returns the existing search instead of saving a duplicate", async () => {
    const a = await save({ from: "London", to: "Nigeria", sort: "newest" });
    const b = await save({ to: "Nigeria", from: "London" });
    expect(b).toBe(a);
    expect(await listSavedSearches(conn.db, "alice")).toHaveLength(1);
  });

  it(`limits each account to ${MAX_SAVED_SEARCHES} saved searches`, async () => {
    for (let i = 0; i < MAX_SAVED_SEARCHES; i++) await save({ to: `Place ${i}` });
    const res = await createSavedSearch(conn.db, "alice", { filters: { to: "One more" } });
    expect(res).toMatchObject({ ok: false, formError: expect.stringMatching(/up to 20/) });
  });

  it("only lets the owner edit, pause or delete", async () => {
    const id = await save({ to: "Nigeria" });
    expect((await updateSavedSearch(conn.db, "bob", id, { filters: { to: "Pakistan" } })).ok).toBe(
      false,
    );
    expect((await setSavedSearchPaused(conn.db, "bob", id, true)).ok).toBe(false);
    expect((await deleteSavedSearch(conn.db, "bob", id)).ok).toBe(false);

    expect(
      (
        await updateSavedSearch(conn.db, "alice", id, {
          name: "Pak",
          filters: { to: "Pakistan" },
          frequency: "daily",
          flexDays: 3,
        })
      ).ok,
    ).toBe(true);
    const [row] = await listSavedSearches(conn.db, "alice");
    expect(row).toMatchObject({
      name: "Pak",
      filters: { to: "Pakistan" },
      frequency: "daily",
      flexDays: 3,
    });
    expect((await setSavedSearchPaused(conn.db, "alice", id, true)).ok).toBe(true);
    expect((await deleteSavedSearch(conn.db, "alice", id)).ok).toBe(true);
    expect(await listSavedSearches(conn.db, "alice")).toHaveLength(0);
  });
});

describe("matching", () => {
  it("matches new listings by country, city and filters, and not others", async () => {
    const toNigeria = await save({ to: "Nigeria" });
    const fromLondonCheap = await save({ from: "London", currency: "USD", maxPrice: "10" });
    const toPakistan = await save({ to: "Pakistan" });
    const lagos = await publish();
    await matchListing(conn.db, lagos, NOW);
    expect(await matchesFor(toNigeria)).toHaveLength(1);
    expect(await matchesFor(fromLondonCheap)).toHaveLength(0); // USD 15 > 10
    expect(await matchesFor(toPakistan)).toHaveLength(0);
  });

  it("uses flexible dates when asked", async () => {
    const exact = await save({ to: "Lagos", date: "2027-02-03" });
    const flexible = await save({ to: "Lagos", date: "2027-02-03" }, { flexDays: 3 });
    const id = await publish(); // departs 1 Feb
    await matchListing(conn.db, id, NOW);
    expect(await matchesFor(exact)).toHaveLength(0);
    expect(await matchesFor(flexible)).toHaveLength(1);
  });

  it("never matches your own listing, older listings, paused searches or sample data", async () => {
    const own = await save({ to: "Nigeria" }, {}, "bob");
    const paused = await save({ to: "Lagos" });
    await setSavedSearchPaused(conn.db, "alice", paused, true);
    const normal = await save({ to: "Nigeria" });

    await matchListing(conn.db, await publish(), NOW);
    expect(await matchesFor(own)).toHaveLength(0);
    expect(await matchesFor(paused)).toHaveLength(0);
    expect(await matchesFor(normal)).toHaveLength(1);

    // Published before the search was saved: the searcher already saw it in results.
    await matchListing(conn.db, await publish({}, { publishedAt: new Date("2020-01-01") }), NOW);
    await matchListing(conn.db, await publish({}, { demo: true }), NOW);
    expect(await matchesFor(normal)).toHaveLength(1);
  });

  it("processes each listing once, so a listing is never alerted twice per search", async () => {
    const id = await save({ to: "Nigeria" });
    const l = await publish();
    await matchListing(conn.db, l, NOW);
    await matchListing(conn.db, l, NOW);
    await runAlertsJob(deps(), NOW);
    await runAlertsJob(deps(), new Date(NOW.getTime() + HOUR));
    expect(await matchesFor(id)).toHaveLength(1);
    expect(outbox).toHaveLength(1);
  });

  it("the job catches up on listings that weren't matched yet", async () => {
    const id = await save({ to: "Nigeria" });
    await publish();
    await publish({ departureDate: "2027-02-05", enquiryDeadline: "2027-02-01" });
    const res = await runAlertsJob(deps(), NOW);
    expect(res).toMatchObject({ listings: 2, matched: 2, emailsSent: 1 });
    expect(await matchesFor(id)).toHaveLength(2);
    expect(outbox[0].subject).toBe("2 new listings: Anywhere → Nigeria");
  });
});

describe("sending", () => {
  it("sends an instant alert with the listing, manage and unsubscribe links", async () => {
    await save({ to: "Nigeria" }, { name: "Lagos trips" });
    const l = await publish();
    const res = await alertForNewListing(deps(), l, NOW);
    expect(res.emailsSent).toBe(1);
    const [mail] = outbox;
    expect(mail.to).toBe("alice@example.com");
    expect(mail.subject).toBe("1 new listing: Lagos trips");
    expect(mail.text).toContain("London → Lagos");
    expect(mail.text).toContain("1 Feb 2027 · 10 kg · US$15.00 per kg");
    expect(mail.text).toMatch(/https:\/\/passengerparcel\.test\/listings\/london-to-lagos-/);
    expect(mail.text).toContain("https://passengerparcel.test/dashboard/alerts");
    expect(mail.headers?.["List-Unsubscribe-Post"]).toBe("List-Unsubscribe=One-Click");
    expect(mail.headers?.["List-Unsubscribe"]).toMatch(
      /^<https:\/\/passengerparcel\.test\/api\/alerts\/unsubscribe\?token=/,
    );
    // Contact details are never put in alert emails.
    expect(mail.text).not.toContain("bob@example.com");
    expect(mail.html).not.toContain("bob@example.com");
  });

  it("sends daily digests at most once a day", async () => {
    const id = await save({ to: "Nigeria" }, { frequency: "daily" });
    await matchListing(conn.db, await publish(), NOW);
    await sendPendingAlerts(deps(), NOW);
    expect(outbox).toHaveLength(1);

    await matchListing(
      conn.db,
      await publish({ departureDate: "2027-02-06", enquiryDeadline: "2027-02-01" }),
      NOW,
    );
    await sendPendingAlerts(deps(), new Date(NOW.getTime() + 2 * HOUR));
    expect(outbox).toHaveLength(1); // waits for tomorrow
    await sendPendingAlerts(deps(), new Date(NOW.getTime() + 24 * HOUR));
    expect(outbox).toHaveLength(2);
    expect(outbox[1].subject).toMatch(/^1 new listing/);
    expect((await matchesFor(id)).every((m) => m.emailedAt)).toBe(true);
  });

  it("skips listings that ended before the email went out", async () => {
    const id = await save({ to: "Nigeria" }, { frequency: "daily" });
    const l = await publish();
    await matchListing(conn.db, l, NOW);
    await conn.db.update(listing).set({ status: "removed_by_publisher" }).where(eq(listing.id, l));
    const res = await sendPendingAlerts(deps(), NOW);
    expect(res).toMatchObject({ emailsSent: 0, skipped: 1 });
    expect((await matchesFor(id))[0].skippedReason).toBe("listing_no_longer_available");
  });

  it("retries after a failed send", async () => {
    await save({ to: "Nigeria" });
    await matchListing(conn.db, await publish(), NOW);
    failSends = true;
    expect(await sendPendingAlerts(deps(), NOW)).toMatchObject({ emailsSent: 0, emailsFailed: 1 });
    failSends = false;
    expect(await sendPendingAlerts(deps(), NOW)).toMatchObject({ emailsSent: 1 });
    expect(outbox).toHaveLength(1);
  });

  it("doesn't email unverified addresses or paused searches", async () => {
    await save({ to: "Nigeria" }, {}, "carol");
    const paused = await save({ to: "Lagos" });
    const l = await publish();
    await matchListing(conn.db, l, NOW);
    await setSavedSearchPaused(conn.db, "alice", paused, true);
    await sendPendingAlerts(deps(), NOW);
    expect(outbox).toHaveLength(0);
  });
});

describe("unsubscribe", () => {
  it("signs and verifies tokens, and rejects tampering", () => {
    const token = signUnsubscribe("s3cret", { kind: "search", id: "abc" });
    expect(verifyUnsubscribe("s3cret", token)).toEqual({ kind: "search", id: "abc" });
    expect(verifyUnsubscribe("other", token)).toBeNull();
    const forged = `${Buffer.from("u:alice").toString("base64url")}.${token.split(".")[1]}`;
    expect(verifyUnsubscribe("s3cret", forged)).toBeNull();
    expect(verifyUnsubscribe("s3cret", "nonsense")).toBeNull();
  });

  it("pauses one search, or all of a user's searches", async () => {
    const a = await save({ to: "Nigeria" });
    const b = await save({ to: "Pakistan" });
    await applyUnsubscribe(conn.db, { kind: "search", id: a });
    let rows = await listSavedSearches(conn.db, "alice");
    expect(rows.find((r) => r.id === a)?.alertsPaused).toBe(true);
    expect(rows.find((r) => r.id === b)?.alertsPaused).toBe(false);
    await applyUnsubscribe(conn.db, { kind: "user", id: "alice" });
    rows = await listSavedSearches(conn.db, "alice");
    expect(rows.every((r) => r.alertsPaused)).toBe(true);
  });
});
