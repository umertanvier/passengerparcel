import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { createDb, type DbConnection } from "@/db/create-db";
import {
  auditLog,
  city,
  country,
  currency,
  listing,
  payment,
  report,
  riskRule,
  searchClick,
  searchEvent,
  session,
  user,
} from "@/db/schema";
import { cleanRiskRuleValue, describeFlag, evaluateRisk, validateRiskRule } from "@/lib/risk-rules";
import {
  getAdminOverview,
  getDemandAnalytics,
  getRevenueReport,
  pruneAnalytics,
} from "@/server/admin/analytics";
import {
  listCountriesForAdmin,
  setCountryEnabled,
  setRouteRule,
  updateFeeSettings,
} from "@/server/admin/settings";
import { hasPermission } from "@/server/auth/permissions";
import { createCipher, deriveDevKey } from "@/server/listings/crypto";
import { getListingBySlug, searchListings } from "@/server/listings/search";
import { createListing, isRouteAllowed } from "@/server/listings/service";
import {
  adminListingAction,
  approveListing,
  AUTO_HOLD_REPORTS,
  createReport,
  createRiskRule,
  listModerationQueue,
  MAX_REPORTS_PER_DAY,
  listModerationQueue as _queue,
  rejectListing,
  resolveReport,
  searchListingsForStaff,
  searchUsers,
  setUserRole,
  suspendUser,
  unsuspendUser,
  type Staff,
} from "@/server/moderation/service";
import { createFeeConfigVersion, getActiveFeeConfig } from "@/server/payments/fee-config";
import type { PaymentProvider } from "@/server/payments/provider";
import { applyPaymentOutcome, startListingCheckout } from "@/server/payments/service";

const NOW = new Date("2027-01-10T09:00:00Z");
const DAY = 86_400_000;
let conn: DbConnection;
let refunds: string[];
let failRefund = false;

const admin: Staff = { id: "admin", email: "admin@example.com", role: "admin" };
const mod: Staff = { id: "mod", email: "mod@example.com", role: "moderator" };
const plain: Staff = { id: "bob", email: "bob@example.com", role: "user" };

const provider: PaymentProvider = {
  name: "fake",
  async createCheckout(req) {
    return { ref: `cs_${req.paymentId}`, url: `https://pay.example/${req.paymentId}` };
  },
  async cancelCheckout() {},
  async retrieveCheckout() {
    return null;
  },
  async refund(req) {
    if (failRefund) throw new Error("provider down");
    refunds.push(req.idempotencyKey);
    return { refundRef: `re_${req.idempotencyKey}` };
  },
};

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
      email: { enabled: true, value: "alice@example.com", consent: true },
      phone: { enabled: false, value: "", consent: false },
      messaging: { enabled: false, value: "", consent: false },
    },
    acceptTerms: true,
    ...overrides,
  };
}

/** Creates a listing for alice and pays for it, as the webhook would. */
async function createAndPay(overrides: Record<string, unknown> = {}) {
  const cipher = createCipher(deriveDevKey("test"));
  const created = await createListing(
    { db: conn.db, cipher },
    "alice",
    listingInput(overrides),
    NOW,
  );
  if (!created.ok) throw new Error(JSON.stringify(created));
  const id = created.data.id;
  const started = await startListingCheckout(
    { db: conn.db, provider, siteUrl: "https://passengerparcel.test" },
    { id: "alice", email: "alice@example.com" },
    id,
    NOW,
  );
  if (!started.ok) throw new Error(JSON.stringify(started));
  const [p] = await conn.db.select().from(payment).where(eq(payment.id, started.data.paymentId));
  const result = await applyPaymentOutcome(
    conn.db,
    "fake",
    {
      eventId: `evt_${Math.random()}`,
      kind: "paid",
      paymentId: p.id,
      amountMinor: p.amountMinor,
      currencyCode: "USD",
    },
    {},
    NOW,
  );
  return { id, paymentId: p.id, result };
}

async function getListing(id: string) {
  const [row] = await conn.db.select().from(listing).where(eq(listing.id, id));
  return row;
}

const auditActions = async () => (await conn.db.select().from(auditLog)).map((a) => a.action);

beforeAll(async () => {
  conn = createDb({ pgliteDataDir: "memory://" });
  await conn.migrate();
  await conn.db.insert(country).values([
    { code: "GB", name: "United Kingdom", listingsEnabled: true },
    { code: "NG", name: "Nigeria", listingsEnabled: true },
    { code: "PK", name: "Pakistan", listingsEnabled: false },
  ]);
  await conn.db.insert(city).values([
    { id: 1, countryCode: "GB", name: "London", asciiName: "London", population: 9_000_000 },
    { id: 2, countryCode: "NG", name: "Lagos", asciiName: "Lagos", population: 15_000_000 },
  ]);
  await conn.db.insert(currency).values([{ code: "USD", name: "US Dollar", minorUnits: 2 }]);
  const old = new Date(NOW.getTime() - 365 * DAY);
  for (const [id, role] of [
    ["alice", "user"],
    ["bob", "user"],
    ["admin", "admin"],
    ["mod", "moderator"],
  ]) {
    await conn.db.insert(user).values({
      id,
      name: id,
      email: `${id}@example.com`,
      emailVerified: true,
      role,
      createdAt: old,
    });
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
  refunds = [];
  failRefund = false;
  await conn.db.delete(report);
  await conn.db.delete(payment);
  await conn.db.delete(listing);
  await conn.db.delete(riskRule);
  await conn.db.delete(auditLog);
  await conn.db.delete(searchEvent);
  await conn.db.update(user).set({ banned: false, banReason: null, banExpires: null });
});

describe("risk rules (pure)", () => {
  const base = {
    text: "",
    originCountry: "GB",
    destinationCountry: "NG",
    accountCreatedAt: new Date(NOW.getTime() - 100 * DAY),
    capacityKg: 10,
    now: NOW,
  };
  const rule = (kind: "keyword" | "route" | "new_account", value: string, enabled = true) => ({
    kind,
    value,
    enabled,
  });

  it("matches whole words and phrases, ignoring case and accents", () => {
    const rules = [rule("keyword", "cash"), rule("keyword", "no questions asked")];
    expect(evaluateRisk(rules, { ...base, text: "Can carry CÁSH envelopes" })).toEqual([
      "keyword:cash",
    ]);
    expect(evaluateRisk(rules, { ...base, text: "cashew nuts and cashmere" })).toEqual([]);
    expect(evaluateRisk(rules, { ...base, text: "No  questions\nasked" })).toEqual([
      "keyword:no questions asked",
    ]);
  });

  it("matches routes with wildcards", () => {
    expect(evaluateRisk([rule("route", "GB-NG")], base)).toEqual(["route:GB-NG"]);
    expect(evaluateRisk([rule("route", "*-NG")], base)).toEqual(["route:*-NG"]);
    expect(evaluateRisk([rule("route", "gb-*")], base)).toEqual(["route:GB-*"]);
    expect(evaluateRisk([rule("route", "NG-GB")], base)).toEqual([]);
  });

  it("flags new accounts offering a lot of space", () => {
    const r = [rule("new_account", "7:20")];
    const young = new Date(NOW.getTime() - 2 * DAY);
    expect(evaluateRisk(r, { ...base, accountCreatedAt: young, capacityKg: 20 })).toEqual([
      "new_account:7:20",
    ]);
    expect(evaluateRisk(r, { ...base, accountCreatedAt: young, capacityKg: 19.5 })).toEqual([]);
    expect(evaluateRisk(r, { ...base, capacityKg: 30 })).toEqual([]);
  });

  it("ignores disabled and invalid rules", () => {
    expect(
      evaluateRisk([rule("keyword", "cash", false), rule("route", "nonsense")], {
        ...base,
        text: "cash",
      }),
    ).toEqual([]);
  });

  it("validates and cleans rule values", () => {
    expect(validateRiskRule("keyword", "a")).toMatch(/2–60/);
    expect(validateRiskRule("route", "*-*")).toMatch(/At least one/);
    expect(validateRiskRule("route", "GB-NG")).toBeNull();
    expect(validateRiskRule("new_account", "0:10")).toMatch(/days:kg/);
    expect(validateRiskRule("new_account", "7:20")).toBeNull();
    expect(cleanRiskRuleValue("keyword", "  Gift   CARD ")).toBe("gift card");
    expect(describeFlag("new_account:7:20")).toBe("Account under 7 days old, 20+ kg");
    expect(describeFlag("keyword:cash")).toBe("Contains “cash”");
  });
});

describe("review after payment", () => {
  it("publishes straight away when no rule matches", async () => {
    await createRiskRule(conn.db, admin, { kind: "keyword", value: "gold" });
    const { id, result } = await createAndPay({ description: "Clothes and books only" });
    expect(result.result).toBe("published");
    expect((await getListing(id)).status).toBe("published");
  });

  it("holds a matching listing for review, hidden from search", async () => {
    await createRiskRule(conn.db, admin, { kind: "keyword", value: "cash" });
    const { id, result } = await createAndPay({ description: "Happy to carry cash" });
    expect(result).toMatchObject({ result: "held_for_review", flags: ["keyword:cash"] });
    const l = await getListing(id);
    expect(l.status).toBe("pending_moderation");
    expect(l.publishedAt).toBeNull();
    expect(l.riskFlags).toEqual(["keyword:cash"]);
    const search = await searchListings(
      conn.db,
      { sort: "soonest", page: 1 },
      { now: NOW, includeDemo: false },
    );
    expect(search.total).toBe(0);
    const queue = await listModerationQueue(conn.db);
    expect(queue.map((q) => q.id)).toEqual([id]);
  });

  it("approving makes it live and is audited", async () => {
    await createRiskRule(conn.db, admin, { kind: "keyword", value: "cash" });
    const { id } = await createAndPay({ description: "cash" });
    const res = await approveListing(conn.db, mod, id, "checked with publisher", NOW);
    expect(res).toMatchObject({
      ok: true,
      data: { firstPublish: true, publisherEmail: "alice@example.com" },
    });
    const l = await getListing(id);
    expect(l.status).toBe("published");
    expect(l.publishedAt).toEqual(NOW);
    expect(await auditActions()).toContain("listing.approve");
    expect((await approveListing(conn.db, mod, id, undefined, NOW)).ok).toBe(false);
  });

  it("rejecting removes it and refunds the fee in full, once", async () => {
    await createRiskRule(conn.db, admin, { kind: "keyword", value: "cash" });
    const { id, paymentId } = await createAndPay({ description: "cash" });
    expect((await rejectListing({ db: conn.db, provider }, mod, id, "x", NOW)).ok).toBe(false); // reason too short
    const res = await rejectListing(
      { db: conn.db, provider },
      mod,
      id,
      "Carrying cash isn’t allowed",
      NOW,
    );
    expect(res).toMatchObject({ ok: true, data: { refunded: ["US$3.00"], failed: [] } });
    expect(refunds).toEqual([`refund_${paymentId}`]);
    expect((await getListing(id)).status).toBe("removed_by_admin");
    const [p] = await conn.db.select().from(payment).where(eq(payment.id, paymentId));
    expect(p.status).toBe("refunded");
    expect(p.refundRef).toBe(`re_refund_${paymentId}`);
    expect(await auditActions()).toEqual(
      expect.arrayContaining(["listing.reject", "payment.refund"]),
    );
    expect((await rejectListing({ db: conn.db, provider }, mod, id, "again please", NOW)).ok).toBe(
      false,
    );
    expect(refunds).toHaveLength(1);
  });

  it("flags a failed refund for follow-up instead of losing it", async () => {
    await createRiskRule(conn.db, admin, { kind: "keyword", value: "cash" });
    const { id, paymentId } = await createAndPay({ description: "cash" });
    failRefund = true;
    const res = await rejectListing({ db: conn.db, provider }, mod, id, "Not allowed here", NOW);
    expect(res).toMatchObject({ ok: true, data: { refunded: [], failed: ["US$3.00"] } });
    const [p] = await conn.db.select().from(payment).where(eq(payment.id, paymentId));
    expect(p.status).toBe("succeeded");
    expect(p.reviewNote).toMatch(/Refund failed/);
    const revenue = await getRevenueReport(conn.db, { days: 30, now: NOW });
    expect(revenue.needsReview.map((r) => r.id)).toContain(paymentId);
  });

  it("only staff can moderate", async () => {
    await createRiskRule(conn.db, admin, { kind: "keyword", value: "cash" });
    const { id } = await createAndPay({ description: "cash" });
    expect(await approveListing(conn.db, plain, id, undefined, NOW)).toMatchObject({ ok: false });
    expect(await createRiskRule(conn.db, mod, { kind: "keyword", value: "gold" })).toMatchObject({
      ok: false,
    });
  });
});

describe("staff listing actions", () => {
  it("hold, restore and remove a live listing", async () => {
    const { id } = await createAndPay();
    expect(
      await adminListingAction(conn.db, mod, id, "hold", "checking a report", NOW),
    ).toMatchObject({ ok: true });
    expect((await getListing(id)).status).toBe("pending_moderation");
    expect(await adminListingAction(conn.db, mod, id, "restore", "looks fine", NOW)).toMatchObject({
      ok: true,
    });
    expect((await getListing(id)).status).toBe("published");
    expect(
      await adminListingAction(conn.db, mod, id, "remove", "prohibited items", NOW),
    ).toMatchObject({ ok: true });
    expect((await getListing(id)).status).toBe("removed_by_admin");
    expect(refunds).toEqual([]); // it was live, so no refund
    expect(await auditActions()).toEqual(
      expect.arrayContaining(["listing.hold", "listing.restore", "listing.remove"]),
    );
  });

  it("requires a reason", async () => {
    const { id } = await createAndPay();
    expect(await adminListingAction(conn.db, mod, id, "remove", " ", NOW)).toMatchObject({
      ok: false,
      fieldErrors: { reason: expect.any(String) },
    });
  });
});

describe("reports", () => {
  it("records a report and accepts repeats quietly", async () => {
    const { id } = await createAndPay();
    const input = { listingId: id, about: "listing" as const, reason: "scam_or_fraud" as const };
    expect(await createReport(conn.db, input, { reporterHash: "v1", now: NOW })).toMatchObject({
      ok: true,
    });
    expect(await createReport(conn.db, input, { reporterHash: "v1", now: NOW })).toMatchObject({
      ok: true,
    });
    const rows = await conn.db.select().from(report);
    expect(rows).toHaveLength(1);
    expect(rows[0].targetLabel).toBe("Listing: London → Lagos, 1 Feb 2027");
  });

  it("reports about the person target the publisher without exposing their id", async () => {
    const { id } = await createAndPay();
    await createReport(
      conn.db,
      { listingId: id, about: "user", reason: "harassment_or_offensive" },
      { reporterHash: "v1", now: NOW },
    );
    const [r] = await conn.db.select().from(report);
    expect(r.targetUserId).toBe("alice");
  });

  it("validates input and refuses own listings", async () => {
    const { id } = await createAndPay();
    expect(
      await createReport(
        conn.db,
        { listingId: id, about: "listing", reason: "other" },
        { reporterHash: "v", now: NOW },
      ),
    ).toMatchObject({
      ok: false,
      fieldErrors: { details: expect.any(String) },
    });
    expect(
      await createReport(
        conn.db,
        { listingId: id, about: "listing", reason: "other", details: "x", reporterEmail: "nope" },
        { reporterHash: "v", now: NOW },
      ),
    ).toMatchObject({ ok: false, fieldErrors: { reporterEmail: expect.any(String) } });
    expect(
      await createReport(
        conn.db,
        { listingId: id, about: "listing", reason: "scam_or_fraud" },
        { reporterId: "alice", reporterHash: "v", now: NOW },
      ),
    ).toMatchObject({ ok: false, formError: expect.stringMatching(/your own/) });
  });

  it("rate limits each visitor", async () => {
    const ids = [];
    for (let i = 0; i <= MAX_REPORTS_PER_DAY; i++)
      ids.push(
        (
          await createAndPay({
            departureDate: `2027-02-${String(i + 1).padStart(2, "0")}`,
            enquiryDeadline: "2027-01-20",
          })
        ).id,
      );
    for (let i = 0; i < MAX_REPORTS_PER_DAY; i++) {
      expect(
        (
          await createReport(
            conn.db,
            { listingId: ids[i], about: "listing", reason: "scam_or_fraud" },
            { reporterHash: "spammer", now: NOW },
          )
        ).ok,
      ).toBe(true);
    }
    expect(
      await createReport(
        conn.db,
        { listingId: ids[MAX_REPORTS_PER_DAY], about: "listing", reason: "scam_or_fraud" },
        { reporterHash: "spammer", now: NOW },
      ),
    ).toMatchObject({ ok: false });
  });

  it(`holds a live listing after ${AUTO_HOLD_REPORTS} independent reports`, async () => {
    const { id } = await createAndPay();
    for (let i = 1; i <= AUTO_HOLD_REPORTS; i++) {
      const res = await createReport(
        conn.db,
        { listingId: id, about: "listing", reason: "scam_or_fraud" },
        { reporterHash: `v${i}`, now: NOW },
      );
      expect(res).toMatchObject({ ok: true, data: { autoHeld: i === AUTO_HOLD_REPORTS } });
    }
    const l = await getListing(id);
    expect(l.status).toBe("pending_moderation");
    expect(l.riskFlags).toEqual([`reports:${AUTO_HOLD_REPORTS}`]);
    // Staff approve it: back live, and the listing reports are closed.
    await approveListing(conn.db, mod, id, "reports not confirmed", NOW);
    expect((await getListing(id)).status).toBe("published");
    expect((await conn.db.select().from(report)).every((r) => r.status === "dismissed")).toBe(true);
  });

  it("resolving a report is audited and happens once", async () => {
    const { id } = await createAndPay();
    await createReport(
      conn.db,
      { listingId: id, about: "listing", reason: "scam_or_fraud" },
      { reporterHash: "v", now: NOW },
    );
    const [r] = await conn.db.select().from(report);
    expect(await resolveReport(conn.db, mod, r.id, "dismissed", "No evidence found", NOW)).toEqual({
      ok: true,
    });
    expect((await resolveReport(conn.db, mod, r.id, "actioned", "Again", NOW)).ok).toBe(false);
    expect(await auditActions()).toEqual(["report.dismissed"]);
  });
});

describe("users", () => {
  it("suspending hides listings and signs the user out; lifting it restores them", async () => {
    const { id } = await createAndPay();
    const slug = (await getListing(id)).slug;
    await conn.db.insert(session).values({
      id: "s1",
      token: "t1",
      userId: "alice",
      expiresAt: new Date(NOW.getTime() + DAY),
      updatedAt: NOW,
    });
    expect(
      await suspendUser(conn.db, mod, "alice", { reason: "scam reports confirmed", days: 7 }, NOW),
    ).toEqual({ ok: true });
    expect(await conn.db.select().from(session).where(eq(session.userId, "alice"))).toHaveLength(0);
    expect(
      (
        await searchListings(
          conn.db,
          { sort: "soonest", page: 1 },
          { now: NOW, includeDemo: false },
        )
      ).total,
    ).toBe(0);
    expect(await getListingBySlug(conn.db, slug, { now: NOW, includeDemo: false })).toBeNull();
    // The suspension ends on its own after 7 days.
    const later = new Date(NOW.getTime() + 8 * DAY);
    expect(
      (
        await searchListings(
          conn.db,
          { sort: "soonest", page: 1 },
          { now: later, includeDemo: false },
        )
      ).total,
    ).toBe(1);
    expect(await unsuspendUser(conn.db, mod, "alice", "appeal accepted", NOW)).toEqual({
      ok: true,
    });
    expect(
      (
        await searchListings(
          conn.db,
          { sort: "soonest", page: 1 },
          { now: NOW, includeDemo: false },
        )
      ).total,
    ).toBe(1);
    expect(await auditActions()).toEqual(
      expect.arrayContaining(["user.suspend", "user.unsuspend"]),
    );
  });

  it("protects staff accounts and yourself", async () => {
    expect(
      await suspendUser(conn.db, mod, "mod", { reason: "testing self", days: null }, NOW),
    ).toMatchObject({ ok: false });
    expect(
      await suspendUser(conn.db, mod, "admin", { reason: "not allowed", days: null }, NOW),
    ).toMatchObject({ ok: false });
    expect(
      await suspendUser(conn.db, plain, "alice", { reason: "not staff", days: null }, NOW),
    ).toMatchObject({ ok: false });
  });

  it("only admins change roles, never their own", async () => {
    expect(await setUserRole(conn.db, mod, "bob", "moderator", "new hire", NOW)).toMatchObject({
      ok: false,
    });
    expect(await setUserRole(conn.db, admin, "admin", "user", "stepping down", NOW)).toMatchObject({
      ok: false,
    });
    expect(await setUserRole(conn.db, admin, "bob", "moderator", "new moderator", NOW)).toEqual({
      ok: true,
    });
    const [b] = await conn.db.select().from(user).where(eq(user.id, "bob"));
    expect(b.role).toBe("moderator");
    await conn.db.update(user).set({ role: "user" }).where(eq(user.id, "bob"));
  });

  it("permission table", () => {
    expect(hasPermission("moderator", "listing:moderate")).toBe(true);
    expect(hasPermission("moderator", "settings:manage")).toBe(false);
    expect(hasPermission("user", "report:review")).toBe(false);
    expect(hasPermission("admin", "user:set-role")).toBe(true);
    expect(hasPermission(undefined, "listing:moderate")).toBe(false);
  });
});

describe("settings", () => {
  it("country and route switches are admin-only, audited, and used by listing checks", async () => {
    expect(
      await setCountryEnabled(conn.db, mod, { code: "PK", enabled: true, note: "legal review ok" }),
    ).toMatchObject({ ok: false });
    expect(
      await setCountryEnabled(conn.db, admin, { code: "PK", enabled: true, note: "ok" }),
    ).toMatchObject({ ok: false });
    expect(
      await setCountryEnabled(
        conn.db,
        admin,
        { code: "pk", enabled: true, note: "legal review 2027-01" },
        NOW,
      ),
    ).toMatchObject({ ok: true });
    expect(await isRouteAllowed(conn.db, "GB", "PK")).toBe(true);
    expect(
      await setRouteRule(
        conn.db,
        admin,
        { origin: "GB", destination: "PK", status: "disabled", note: "airline restriction" },
        NOW,
      ),
    ).toEqual({ ok: true });
    expect(await isRouteAllowed(conn.db, "GB", "PK")).toBe(false);
    expect(
      await setRouteRule(
        conn.db,
        admin,
        { origin: "GB", destination: "PK", status: "clear", note: "restriction lifted" },
        NOW,
      ),
    ).toEqual({ ok: true });
    expect(await isRouteAllowed(conn.db, "GB", "PK")).toBe(true);
    await setCountryEnabled(
      conn.db,
      admin,
      { code: "PK", enabled: false, note: "reset for tests" },
      NOW,
    );
    expect(await auditActions()).toEqual(
      expect.arrayContaining(["country.enable", "route.disable", "route.clear", "country.disable"]),
    );
  });

  it("fee changes create a new version and are audited", async () => {
    // Uses the real clock: a version only applies from its effective time.
    const before = await getActiveFeeConfig(conn.db);
    const rules = { USD: { minMinor: 200, maxMinor: 2500 } };
    expect(
      await updateFeeSettings(conn.db, admin, {
        percentBp: before!.percentBp,
        currencyRules: rules,
        note: "no change",
      }),
    ).toMatchObject({ ok: false });
    const res = await updateFeeSettings(conn.db, admin, {
      percentBp: 250,
      currencyRules: rules,
      note: "price review",
    });
    expect(res).toMatchObject({ ok: true, data: { version: before!.version + 1 } });
    expect((await getActiveFeeConfig(conn.db))!.percentBp).toBe(250);
    expect(await auditActions()).toContain("fees.update");
    await updateFeeSettings(conn.db, admin, {
      percentBp: 200,
      currencyRules: rules,
      note: "back to default",
    });
  });
});

describe("analytics", () => {
  async function search(
    o: string | null,
    d: string | null,
    results: number,
    visitor: string,
    extra: object = {},
  ) {
    const id = crypto.randomUUID();
    await conn.db.insert(searchEvent).values({
      id,
      originText: o?.toLowerCase() ?? null,
      destinationText: d?.toLowerCase() ?? null,
      originCountry: o === "London" ? "GB" : o === "Karachi" ? "PK" : null,
      destinationCountry: d === "Lagos" ? "NG" : d === "Karachi" ? "PK" : null,
      filters: extra,
      resultCount: results,
      sessionHash: visitor,
      createdAt: new Date(NOW.getTime() - DAY),
    });
    return id;
  }

  it("counts demand, zero results, click-through and supply gaps from real rows", async () => {
    const { id } = await createAndPay();
    const s1 = await search("London", "Lagos", 1, "v1", { date: "2027-02-01" });
    await search("London", "Lagos", 1, "v2", { currency: "USD", maxPrice: "20" });
    await search("London", "Karachi", 0, "v1");
    await search("London", "Karachi", 0, "v2");
    await search("Atlantis", "Mars", 0, "v3"); // one visitor: hidden as free text
    await conn.db.insert(searchClick).values({ searchEventId: s1, listingId: id });

    const d = await getDemandAnalytics(conn.db, { days: 30, now: NOW });
    expect(d.searches).toBe(5);
    expect(d.visitors).toBe(3);
    expect(d.zeroResults).toBe(3);
    expect(d.clickThroughRate).toBe(0.5);
    const gbng = d.routes.find((r) => r.originCountry === "GB" && r.destinationCountry === "NG")!;
    expect(gbng).toMatchObject({ searches: 2, visitors: 2, liveListings: 1 });
    expect(d.gaps[0]).toMatchObject({
      originCountry: "GB",
      destinationCountry: "PK",
      liveListings: 0,
    });
    expect(d.zeroTextRoutes).toEqual([
      expect.objectContaining({ originText: "london", destinationText: "karachi", visitors: 2 }),
    ]);
    expect(d.travelMonths).toEqual([{ month: "2027-02", searches: 1 }]);
    expect(d.priceFilters).toEqual([{ currency: "USD", maxPrice: "20", searches: 1 }]);
  });

  it("overview counts real listings and revenue only", async () => {
    await createAndPay();
    await conn.db.update(listing).set({ isDemo: true }).where(eq(listing.status, "draft"));
    const o = await getAdminOverview(conn.db, NOW);
    expect(o.activeListings).toBe(1);
    expect(o.revenue).toEqual([
      expect.objectContaining({
        total: expect.objectContaining({ formatted: "US$3.00", count: 1 }),
      }),
    ]);
    expect(o.createdByWeek.reduce((s, w) => s + w.n, 0)).toBe(1);
  });

  it("deletes analytics past retention", async () => {
    await conn.db.insert(searchEvent).values({
      id: crypto.randomUUID(),
      filters: {},
      resultCount: 0,
      sessionHash: "old",
      createdAt: new Date(NOW.getTime() - 500 * DAY),
    });
    await search("London", "Lagos", 0, "new");
    expect(await pruneAnalytics(conn.db, NOW)).toEqual({ searchEvents: 1, contactReveals: 0 });
    expect(await conn.db.select().from(searchEvent)).toHaveLength(1);
  });
});

describe("staff lists", () => {
  it("counts each user's own listings and reports", async () => {
    const { id } = await createAndPay();
    await createReport(
      conn.db,
      { listingId: id, about: "user", reason: "scam_or_fraud" },
      { reporterHash: "v", now: NOW },
    );
    const users = await searchUsers(conn.db, { q: "example.com" });
    const alice = users.find((u) => u.id === "alice")!;
    const bob = users.find((u) => u.id === "bob")!;
    expect(alice).toMatchObject({ listings: 1, openReports: 1 });
    expect(bob).toMatchObject({ listings: 0, openReports: 0 });
  });

  it("finds listings by city or email with their open report count", async () => {
    const { id } = await createAndPay();
    await createReport(
      conn.db,
      { listingId: id, about: "listing", reason: "scam_or_fraud" },
      { reporterHash: "v", now: NOW },
    );
    expect(await searchListingsForStaff(conn.db, { q: "lagos" })).toEqual([
      expect.objectContaining({ id, openReports: 1, publisherEmail: "alice@example.com" }),
    ]);
    expect(await searchListingsForStaff(conn.db, { q: "nowhere" })).toEqual([]);
    expect(await _queue(conn.db)).toEqual([]);
  });

  it("counts live listings per country", async () => {
    await createAndPay();
    const countries = await listCountriesForAdmin(conn.db, NOW);
    expect(countries.find((c) => c.code === "GB")?.liveListings).toBe(1);
    expect(countries.find((c) => c.code === "PK")?.liveListings).toBe(0);
  });
});
