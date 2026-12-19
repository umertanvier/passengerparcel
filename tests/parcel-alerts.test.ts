import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { createDb, type DbConnection } from "@/db/create-db";
import { alertMatch, city, country, currency, listing, savedSearch, user } from "@/db/schema";
import type { EmailMessage } from "@/server/email/templates";
import { listingDecisionEmail } from "@/server/email/templates";
import { createCipher, deriveDevKey } from "@/server/listings/crypto";
import { createListing } from "@/server/listings/service";
import { createParcelRequest } from "@/server/parcels/service";
import {
  alertForNewListing,
  createSavedSearch,
  describeFilters,
  normaliseSavedFilters,
  runAlertsJob,
  savedSearchHref,
  updateSavedSearch,
  type AlertDeps,
} from "@/server/alerts/service";

const NOW = new Date("2027-01-10T09:00:00Z");
let conn: DbConnection;
let outbox: EmailMessage[];

const deps = (): AlertDeps => ({
  db: conn.db,
  siteUrl: "https://passengerparcel.test",
  secret: "test-secret",
  send: async (m) => {
    outbox.push(m);
  },
});
const listingDeps = () => ({ db: conn.db, cipher: createCipher(deriveDevKey("test")) });

const contacts = {
  email: { enabled: true, value: "someone@example.com", consent: true },
  messaging: { enabled: false, value: "", consent: false },
};

async function postRequest(owner = "sana", overrides: Record<string, unknown> = {}) {
  const res = await createParcelRequest(
    listingDeps(),
    owner,
    {
      originCountry: "GB",
      originCityId: 1,
      destinationCountry: "NG",
      destinationCityId: 2,
      itemName: "Children’s clothing",
      contents: "Two bags of folded children’s clothes and shoes, open for inspection",
      weightKg: "4",
      neededByDate: "2027-02-15",
      budget: "40",
      currencyCode: "GBP",
      notes: "",
      contacts,
      declareContents: true,
      notProhibited: true,
      allowInspection: true,
      unsealed: true,
      ownership: true,
      acceptTerms: true,
      ...overrides,
    },
    NOW,
  );
  if (!res.ok) throw new Error(JSON.stringify(res));
  return res.data.id;
}

async function publishSpace(owner = "sana") {
  const res = await createListing(
    listingDeps(),
    owner,
    {
      originCountry: "GB",
      originCityId: 1,
      destinationCountry: "NG",
      destinationCityId: 2,
      departureDate: "2027-02-01",
      enquiryDeadline: "2027-01-28",
      capacityKg: "10",
      pricePerKg: "15",
      currencyCode: "USD",
      contacts,
      acceptTerms: true,
    },
    NOW,
  );
  if (!res.ok) throw new Error(JSON.stringify(res));
  await conn.db
    .update(listing)
    .set({ status: "published", publishedAt: NOW })
    .where(eq(listing.id, res.data.id));
  return res.data.id;
}

async function save(kind: "space" | "request", filters: Record<string, unknown>, owner = "tom") {
  const res = await createSavedSearch(conn.db, owner, { kind, filters });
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
  ]);
  await conn.db.insert(city).values([
    { id: 1, countryCode: "GB", name: "London", asciiName: "London", population: 9_000_000 },
    { id: 2, countryCode: "NG", name: "Lagos", asciiName: "Lagos", population: 15_000_000 },
  ]);
  await conn.db.insert(currency).values([
    { code: "USD", name: "US Dollar", minorUnits: 2 },
    { code: "GBP", name: "Pound Sterling", minorUnits: 2 },
  ]);
  for (const id of ["sana", "tom"]) {
    await conn.db
      .insert(user)
      .values({ id, name: id, email: `${id}@example.com`, emailVerified: true });
  }
});

afterAll(async () => {
  await conn.close();
});

beforeEach(async () => {
  outbox = [];
  // Saved searches only match what's published after they were saved.
  await conn.db.delete(savedSearch);
  await conn.db.delete(listing);
});

describe("saving a parcel request search", () => {
  it("keeps only the request filters, with no flexible dates", async () => {
    expect(
      normaliseSavedFilters(
        { from: " London ", to: "Nigeria", date: "2027-02-01", maxKg: "50", minKg: "3" },
        "request",
      ),
    ).toEqual({ from: "London", to: "Nigeria", date: "2027-02-01", maxKg: 32 });

    const id = await createSavedSearch(conn.db, "tom", {
      kind: "request",
      filters: { to: "Nigeria" },
      flexDays: 3,
    });
    expect(id.ok).toBe(true);
    const [row] = await conn.db.select().from(savedSearch);
    expect(row).toMatchObject({ kind: "request", flexDays: 0, filters: { to: "Nigeria" } });
  });

  it("treats the same filters for each kind as two different searches", async () => {
    const a = await save("space", { to: "Nigeria" });
    const b = await save("request", { to: "Nigeria" });
    expect(a).not.toBe(b);
    expect(await save("request", { to: "Nigeria" })).toBe(b);
  });

  it("keeps its kind when edited", async () => {
    const id = await save("request", { to: "Nigeria" });
    const res = await updateSavedSearch(conn.db, "tom", id, {
      kind: "space",
      name: "Lagos requests",
      filters: { to: "Lagos", maxKg: "5" },
    });
    expect(res.ok).toBe(true);
    const [row] = await conn.db.select().from(savedSearch).where(eq(savedSearch.id, id));
    expect(row).toMatchObject({ kind: "request", filters: { to: "Lagos", maxKg: 5 } });
  });

  it("describes and links to the right page", () => {
    const f = { from: "London", to: "Nigeria", date: "2027-02-01", maxKg: 5 };
    expect(describeFilters(f, 0, "request")).toBe(
      "Parcel requests · From London · To Nigeria · Still needed on 1 Feb 2027 · Up to 5 kg",
    );
    expect(savedSearchHref("request", f)).toBe(
      "/parcels?from=London&to=Nigeria&date=2027-02-01&maxKg=5&sort=newest",
    );
    expect(savedSearchHref("space", { to: "Nigeria" })).toMatch(/^\/explore\?/);
  });
});

describe("parcel request alerts", () => {
  it("emails travellers about a matching new request, and never a luggage search", async () => {
    const requests = await save("request", { from: "London", to: "Nigeria", maxKg: 5 });
    const trips = await save("space", { from: "London", to: "Nigeria" });

    const id = await postRequest();
    const res = await alertForNewListing(deps(), id, NOW);

    expect(res.emailsSent).toBe(1);
    expect(await matchesFor(requests)).toHaveLength(1);
    expect(await matchesFor(trips)).toHaveLength(0);
    const [mail] = outbox;
    expect(mail.to).toBe("tom@example.com");
    expect(mail.subject).toBe("1 new parcel request: London → Nigeria");
    expect(mail.html).toContain("https://passengerparcel.test/parcels/");
    expect(mail.text).toContain("Children’s clothing: London → Lagos");
    expect(mail.text).toContain("Needed by 15 Feb 2027 · about 4 kg · £40.00 budget");
    expect(mail.text).toContain("never carry a sealed package");
  });

  it("leaves out requests too heavy, needed too soon, or on another route", async () => {
    const light = await save("request", { to: "Nigeria", maxKg: 2 });
    const late = await save("request", { to: "Nigeria", date: "2027-03-01" });
    const elsewhere = await save("request", { to: "United Kingdom" });
    await alertForNewListing(deps(), await postRequest(), NOW);
    for (const s of [light, late, elsewhere]) expect(await matchesFor(s)).toHaveLength(0);
    expect(outbox).toHaveLength(0);
  });

  it("never alerts senders about their own request, or about held ones", async () => {
    await save("request", { to: "Nigeria" }, "sana");
    await alertForNewListing(deps(), await postRequest("sana"), NOW);
    expect(outbox).toHaveLength(0);

    await save("request", { to: "Nigeria" });
    const id = await postRequest("sana");
    await conn.db.update(listing).set({ status: "pending_moderation" }).where(eq(listing.id, id));
    await conn.db.update(listing).set({ alertsProcessedAt: null }).where(eq(listing.id, id));
    await runAlertsJob(deps(), NOW);
    expect(outbox).toHaveLength(0);
  });

  it("keeps luggage space alerts exactly as they were", async () => {
    const trips = await save("space", { from: "London", to: "Nigeria" });
    await save("request", { to: "Nigeria" });
    const id = await publishSpace();
    await alertForNewListing(deps(), id, NOW);
    expect(await matchesFor(trips)).toHaveLength(1);
    expect(outbox).toHaveLength(1);
    expect(outbox[0].subject).toBe("1 new listing: London → Nigeria");
    expect(outbox[0].html).toContain("https://passengerparcel.test/listings/");
  });
});

describe("review emails", () => {
  it("talk about a parcel request, with links to request pages", () => {
    const mail = listingDecisionEmail("sana@example.com", {
      title: "London → Lagos, 15 Feb 2027",
      approved: true,
      kind: "request",
      listingUrl: "https://passengerparcel.test/parcels/x",
      dashboardUrl: "https://passengerparcel.test/dashboard/parcels",
    });
    expect(mail.subject).toBe("Your parcel request is live: London → Lagos, 15 Feb 2027");
    expect(mail.text).toContain("ends automatically after the date you need the item by");
    expect(mail.html).toContain("/parcels/x");
  });
});
