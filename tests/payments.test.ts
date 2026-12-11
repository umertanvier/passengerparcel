import { createHmac } from "node:crypto";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { createDb, type DbConnection } from "@/db/create-db";
import {
  city,
  country,
  currency,
  feeConfiguration,
  listing,
  listingEvent,
  payment,
  paymentWebhookEvent,
  riskRule,
  routeRule,
  user,
} from "@/db/schema";
import { isFreePeriod, parseFreeUntil } from "@/lib/launch-offer";
import { createCipher, deriveDevKey } from "@/server/listings/crypto";
import { createListing, type ListingDeps } from "@/server/listings/service";
import { createFeeConfigVersion, getActiveFeeConfig } from "@/server/payments/fee-config";
import type { CheckoutRequest, PaymentProvider } from "@/server/payments/provider";
import { WebhookSignatureError } from "@/server/payments/provider";
import {
  applyPaymentOutcome,
  getCheckoutPreview,
  getUserPayment,
  getUserPayments,
  publishFreeListing,
  reconcilePayment,
  runExpiryJob,
  startListingCheckout,
  STALE_PENDING_PAYMENT_MS,
  type PaymentDeps,
} from "@/server/payments/service";
import {
  createPaypalProvider,
  fromPaypalAmount,
  paypalEventToAction,
  toPaypalAmount,
  verifyPaypalWebhook,
} from "@/server/payments/paypal";
import {
  createStripeProvider,
  stripeEventToOutcome,
  verifyStripeWebhook,
} from "@/server/payments/stripe";

const NOW = new Date("2027-01-10T09:00:00Z");
let conn: DbConnection;
let listingDeps: ListingDeps;

/** Records checkouts instead of calling a real provider. */
function fakeProvider(opts: { fail?: boolean } = {}) {
  const created: CheckoutRequest[] = [];
  const cancelled: string[] = [];
  const provider: PaymentProvider = {
    name: "fake",
    async createCheckout(req) {
      if (opts.fail) throw new Error("provider down");
      created.push(req);
      return {
        ref: `cs_${created.length}_${req.paymentId.slice(0, 6)}`,
        url: `https://pay.example/${req.paymentId}`,
      };
    },
    async cancelCheckout(ref) {
      cancelled.push(ref);
    },
    async retrieveCheckout() {
      return null;
    },
    async refund(req) {
      return { refundRef: `re_${req.idempotencyKey}` };
    },
  };
  return { provider, created, cancelled };
}

function deps(provider: PaymentProvider): PaymentDeps {
  return { db: conn.db, provider, siteUrl: "https://passengerparcel.test" };
}

const alice = { id: "alice", email: "alice@example.com" };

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

async function newListing(overrides: Record<string, unknown> = {}, owner = "alice") {
  const res = await createListing(listingDeps, owner, listingInput(overrides), NOW);
  if (!res.ok) throw new Error(JSON.stringify(res));
  return res.data.id;
}

async function getListing(id: string) {
  const [row] = await conn.db.select().from(listing).where(eq(listing.id, id));
  return row;
}

async function getPayment(id: string) {
  const [row] = await conn.db.select().from(payment).where(eq(payment.id, id));
  return row;
}

async function checkout(listingId: string, provider = fakeProvider().provider) {
  const res = await startListingCheckout(deps(provider), alice, listingId, NOW);
  if (!res.ok) throw new Error(JSON.stringify(res));
  return res.data.paymentId;
}

const paid = (paymentId: string, extra: object = {}) =>
  applyPaymentOutcome(
    conn.db,
    "fake",
    {
      eventId: `evt_${Math.random()}`,
      kind: "paid",
      paymentId,
      amountMinor: 300,
      currencyCode: "USD",
      ...extra,
    },
    {},
    NOW,
  );

beforeAll(async () => {
  conn = createDb({ pgliteDataDir: "memory://" });
  await conn.migrate();
  listingDeps = { db: conn.db, cipher: createCipher(deriveDevKey("test")) };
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
  for (const id of ["alice", "bob"]) {
    await conn.db
      .insert(user)
      .values({ id, name: id, email: `${id}@example.com`, emailVerified: true });
  }
  const saved = await createFeeConfigVersion(conn.db, {
    percentBp: 200,
    currencyRules: { USD: { minMinor: 200, maxMinor: 2500 } },
    createdBy: "test",
    effectiveFrom: new Date(0),
  });
  expect(saved).toEqual({ ok: true, version: 1 });
});

afterAll(async () => {
  await conn.close();
});

beforeEach(async () => {
  await conn.db.delete(payment);
  await conn.db.delete(paymentWebhookEvent);
  await conn.db.delete(listing);
  await conn.db.delete(routeRule);
});

describe("fee configuration", () => {
  it("is versioned: a change adds a version and keeps the old one", async () => {
    const before = await getActiveFeeConfig(conn.db, NOW);
    expect(before?.version).toBe(1);
    const res = await createFeeConfigVersion(conn.db, {
      percentBp: 300,
      currencyRules: { USD: { minMinor: 200, maxMinor: 2500 } },
      createdBy: "test",
      effectiveFrom: new Date("2030-01-01T00:00:00Z"), // future: not active yet
    });
    expect(res).toEqual({ ok: true, version: 2 });
    expect((await getActiveFeeConfig(conn.db, NOW))?.version).toBe(1);
    expect((await getActiveFeeConfig(conn.db, new Date("2030-02-01")))?.percentBp).toBe(300);
    await conn.db.delete(feeConfiguration).where(eq(feeConfiguration.version, 2));
  });

  it("rejects invalid rules", async () => {
    const res = await createFeeConfigVersion(conn.db, {
      percentBp: 200,
      currencyRules: { USD: { minMinor: 500, maxMinor: 100 } },
      createdBy: "test",
    });
    expect(res.ok).toBe(false);
  });
});

describe("checkout", () => {
  it("shows the fee before payment", async () => {
    const id = await newListing();
    const preview = await getCheckoutPreview(conn.db, "alice", id, NOW);
    expect(preview?.blocker).toBeNull();
    expect(preview?.quote).toMatchObject({
      available: true,
      feeMinor: 300,
      listingValueMinor: 15000,
    });
    expect(preview?.title).toBe("London → Lagos · Mon, 1 Feb 2027");
  });

  it("creates a pending payment and a provider checkout for the exact fee", async () => {
    const id = await newListing();
    const fake = fakeProvider();
    const res = await startListingCheckout(deps(fake.provider), alice, id, NOW);
    expect(res.ok).toBe(true);
    expect(fake.created).toHaveLength(1);
    const req = fake.created[0];
    expect(req).toMatchObject({
      amountMinor: 300,
      currencyCode: "USD",
      customerEmail: "alice@example.com",
    });
    expect(req.successUrl).toBe(
      `https://passengerparcel.test/dashboard/payments/${req.paymentId}?from=checkout`,
    );
    expect(req.expiresAt.getTime() - NOW.getTime()).toBe(60 * 60 * 1000);
    const p = await getPayment(req.paymentId);
    expect(p).toMatchObject({
      status: "pending",
      amountMinor: 300,
      feeConfigVersion: 1,
      listingId: id,
    });
    expect(p.providerRef).toMatch(/^cs_1_/);
    expect(p.breakdown).toMatchObject({
      applied: "percent",
      capacityKg: 10,
      pricePerKgMinor: 1500,
    });
  });

  it("refuses someone else's listing", async () => {
    const id = await newListing({}, "bob");
    const res = await startListingCheckout(deps(fakeProvider().provider), alice, id, NOW);
    expect(res).toMatchObject({ ok: false, formError: "Listing not found." });
  });

  it("refuses currencies without a fee rule", async () => {
    const id = await newListing({ currencyCode: "GBP" });
    const res = await startListingCheckout(deps(fakeProvider().provider), alice, id, NOW);
    expect(res).toMatchObject({
      ok: false,
      formError: expect.stringMatching(/GBP aren’t available/),
    });
  });

  it("refuses routes that were disabled after the listing was created", async () => {
    const id = await newListing();
    await conn.db
      .insert(routeRule)
      .values({ originCountry: "GB", destinationCountry: "NG", status: "disabled" });
    const res = await startListingCheckout(deps(fakeProvider().provider), alice, id, NOW);
    expect(res).toMatchObject({ ok: false, formError: expect.stringMatching(/paused/) });
  });

  it("refuses listings that are already live", async () => {
    const id = await newListing();
    await paid(await checkout(id));
    const res = await startListingCheckout(deps(fakeProvider().provider), alice, id, NOW);
    expect(res).toMatchObject({
      ok: false,
      formError: expect.stringMatching(/doesn’t need a payment/),
    });
  });

  it("cancels the previous unfinished checkout when a new one starts", async () => {
    const id = await newListing();
    const fake = fakeProvider();
    const first = await checkout(id, fake.provider);
    const second = await checkout(id, fake.provider);
    expect((await getPayment(first)).status).toBe("cancelled");
    expect((await getPayment(second)).status).toBe("pending");
    expect(fake.cancelled).toHaveLength(1);
    // Replaced attempts are hidden from the history.
    expect((await getUserPayments(conn.db, "alice")).map((p) => p.id)).toEqual([second]);
  });

  it("marks the payment failed if the provider is unavailable", async () => {
    const id = await newListing();
    const res = await startListingCheckout(
      deps(fakeProvider({ fail: true }).provider),
      alice,
      id,
      NOW,
    );
    expect(res).toMatchObject({ ok: false, formError: expect.stringMatching(/couldn’t open/) });
    const [p] = await conn.db.select().from(payment);
    expect(p).toMatchObject({ status: "failed", failureReason: "checkout_unavailable" });
    expect((await getListing(id)).status).toBe("pending_payment");
  });
});

describe("payment results", () => {
  it("a successful payment publishes the listing (acceptance 5)", async () => {
    const id = await newListing();
    const paymentId = await checkout(id);
    const res = await paid(paymentId, { providerPaymentRef: "pi_123" });
    expect(res).toMatchObject({ result: "published", listingId: id });
    const l = await getListing(id);
    expect(l.status).toBe("published");
    expect(l.publishedAt?.toISOString()).toBe(NOW.toISOString());
    expect(await getPayment(paymentId)).toMatchObject({
      status: "succeeded",
      providerPaymentRef: "pi_123",
    });
    const events = await conn.db.select().from(listingEvent).where(eq(listingEvent.listingId, id));
    expect(events.at(-1)).toMatchObject({ toStatus: "published", actorType: "system" });
  });

  it("a failed payment does not publish (acceptance 6), and can be retried", async () => {
    const id = await newListing();
    const paymentId = await checkout(id);
    const res = await applyPaymentOutcome(
      conn.db,
      "fake",
      { eventId: "e1", kind: "failed", paymentId },
      {},
      NOW,
    );
    expect(res.result).toBe("failed");
    expect((await getListing(id)).status).toBe("payment_failed");
    expect((await getPayment(paymentId)).status).toBe("failed");

    const retry = await checkout(id);
    expect((await getListing(id)).status).toBe("pending_payment");
    await paid(retry);
    expect((await getListing(id)).status).toBe("published");
  });

  it("an abandoned checkout leaves the listing awaiting payment", async () => {
    const id = await newListing();
    const paymentId = await checkout(id);
    await applyPaymentOutcome(
      conn.db,
      "fake",
      { eventId: "e2", kind: "expired", paymentId },
      {},
      NOW,
    );
    expect((await getPayment(paymentId)).status).toBe("cancelled");
    expect((await getListing(id)).status).toBe("pending_payment");
  });

  it("processes a repeated webhook delivery only once", async () => {
    const id = await newListing();
    const paymentId = await checkout(id);
    const outcome = {
      eventId: "evt_same",
      kind: "paid" as const,
      paymentId,
      amountMinor: 300,
      currencyCode: "USD",
    };
    const first = await applyPaymentOutcome(conn.db, "fake", outcome, { dedupeEvent: true }, NOW);
    const again = await applyPaymentOutcome(conn.db, "fake", outcome, { dedupeEvent: true }, NOW);
    expect(first.result).toBe("published");
    expect(again.result).toBe("duplicate_event");
    // A different event for an already-paid payment changes nothing.
    expect((await paid(paymentId)).result).toBe("unchanged");
  });

  it("finds the payment by the provider's checkout reference", async () => {
    const id = await newListing();
    const paymentId = await checkout(id);
    const { providerRef } = await getPayment(paymentId);
    const res = await applyPaymentOutcome(
      conn.db,
      "fake",
      { eventId: "e3", kind: "paid", ref: providerRef!, amountMinor: 300, currencyCode: "USD" },
      {},
      NOW,
    );
    expect(res.result).toBe("published");
  });

  it("does not publish if the amount paid doesn't match", async () => {
    const id = await newListing();
    const paymentId = await checkout(id);
    const res = await paid(paymentId, { amountMinor: 1 });
    expect(res.result).toBe("amount_mismatch");
    expect((await getListing(id)).status).toBe("pending_payment");
    expect((await getPayment(paymentId)).reviewNote).toMatch(/expected 300 USD/);
  });

  it("ignores unknown payments and other providers' events", async () => {
    const id = await newListing();
    const paymentId = await checkout(id);
    expect((await paid("00000000-0000-0000-0000-000000000000")).result).toBe("unknown_payment");
    expect((await paid("not-a-uuid")).result).toBe("unknown_payment");
    const other = await applyPaymentOutcome(
      conn.db,
      "stripe",
      { eventId: "x", kind: "paid", paymentId },
      {},
      NOW,
    );
    expect(other.result).toBe("unknown_payment");
    expect((await getListing(id)).status).toBe("pending_payment");
  });

  it("still honours a replaced checkout that the user paid, and flags a double payment for refund", async () => {
    const id = await newListing();
    const first = await checkout(id);
    const second = await checkout(id); // first is now "cancelled"
    expect((await paid(first)).result).toBe("published");
    const dup = await paid(second);
    expect(dup).toMatchObject({ result: "recorded", note: expect.stringMatching(/Paid twice/) });
    expect((await getPayment(second)).status).toBe("succeeded");
  });

  it("flags a payment for a listing removed during checkout instead of reviving it", async () => {
    const id = await newListing();
    const paymentId = await checkout(id);
    await conn.db.update(listing).set({ status: "removed_by_publisher" }).where(eq(listing.id, id));
    const res = await paid(paymentId);
    expect(res).toMatchObject({ result: "recorded", note: expect.stringMatching(/Refund due/) });
    expect((await getListing(id)).status).toBe("removed_by_publisher");
  });

  it("keeps payment records when the listing is deleted", async () => {
    const id = await newListing();
    const paymentId = await checkout(id);
    await paid(paymentId);
    await conn.db.delete(listing).where(eq(listing.id, id));
    expect(await getPayment(paymentId)).toMatchObject({ listingId: null, status: "succeeded" });
  });

  it("only shows a payment to the person who made it", async () => {
    const id = await newListing();
    const paymentId = await checkout(id);
    expect(await getUserPayment(conn.db, "alice", paymentId)).not.toBeNull();
    expect(await getUserPayment(conn.db, "bob", paymentId)).toBeNull();
  });
});

describe("free launch period", () => {
  const until = new Date("2027-01-20T23:59:59.999Z");

  it("reads the end date as the end of that day (UTC)", () => {
    expect(parseFreeUntil("2027-01-20")).toEqual(until);
    expect(parseFreeUntil("2027-01-20T12:00:00Z")).toEqual(new Date("2027-01-20T12:00:00Z"));
    expect(parseFreeUntil("")).toBeNull();
    expect(parseFreeUntil("soon")).toBeNull();
    expect(isFreePeriod(until, NOW)).toBe(true);
    expect(isFreePeriod(until, new Date("2027-01-21T00:00:00Z"))).toBe(false);
    expect(isFreePeriod(null, NOW)).toBe(false);
  });

  it("publishes without a payment record", async () => {
    const id = await newListing();
    const res = await publishFreeListing(conn.db, "alice", id, until, NOW);
    expect(res).toMatchObject({ ok: true, data: { listingId: id, heldForReview: false } });
    const l = await getListing(id);
    expect(l.status).toBe("published");
    expect(l.publishedAt).toEqual(NOW);
    expect(await conn.db.select().from(payment).where(eq(payment.listingId, id))).toEqual([]);
    const events = await conn.db.select().from(listingEvent).where(eq(listingEvent.listingId, id));
    expect(events.at(-1)?.reason).toBe("published free (launch period)");
  });

  it("publishes in currencies that have no fee rule", async () => {
    const id = await newListing({ currencyCode: "GBP" });
    const res = await publishFreeListing(conn.db, "alice", id, until, NOW);
    expect(res.ok).toBe(true);
    expect((await getListing(id)).status).toBe("published");
  });

  it("still holds risky listings for review", async () => {
    await conn.db.insert(riskRule).values({ kind: "keyword", value: "cash", enabled: true });
    try {
      const id = await newListing({ description: "Happy to carry, cash only" });
      const res = await publishFreeListing(conn.db, "alice", id, until, NOW);
      expect(res).toMatchObject({ ok: true, data: { heldForReview: true } });
      expect((await getListing(id)).status).toBe("pending_moderation");
    } finally {
      await conn.db.delete(riskRule);
    }
  });

  it("refuses once the period has ended, or without one", async () => {
    const id = await newListing();
    const after = new Date("2027-01-21T00:00:01Z");
    expect(await publishFreeListing(conn.db, "alice", id, until, after)).toMatchObject({
      ok: false,
      formError: expect.stringMatching(/free launch period has ended/),
    });
    expect((await publishFreeListing(conn.db, "alice", id, null, NOW)).ok).toBe(false);
    expect((await getListing(id)).status).toBe("pending_payment");
  });

  it("refuses someone else's listing, live listings and disabled routes", async () => {
    const id = await newListing();
    expect((await publishFreeListing(conn.db, "bob", id, until, NOW)).ok).toBe(false);
    await publishFreeListing(conn.db, "alice", id, until, NOW);
    expect(await publishFreeListing(conn.db, "alice", id, until, NOW)).toMatchObject({
      ok: false,
      formError: "This listing doesn’t need a payment.",
    });
    const other = await newListing();
    await conn.db.update(country).set({ listingsEnabled: false }).where(eq(country.code, "NG"));
    try {
      expect((await publishFreeListing(conn.db, "alice", other, until, NOW)).ok).toBe(false);
    } finally {
      await conn.db.update(country).set({ listingsEnabled: true }).where(eq(country.code, "NG"));
    }
  });

  it("cancels an open checkout so it can't also be paid", async () => {
    const id = await newListing();
    const paymentId = await checkout(id);
    await publishFreeListing(conn.db, "alice", id, until, NOW);
    expect((await getPayment(paymentId)).status).toBe("cancelled");
    expect(await paid(paymentId)).toMatchObject({ result: "recorded" });
  });
});

describe("expiry job", () => {
  it("expires listings after their departure date and cancels stale checkouts", async () => {
    const live = await newListing();
    await paid(await checkout(live));
    const waiting = await newListing();
    const stale = await checkout(waiting);
    await conn.db
      .update(payment)
      .set({ createdAt: new Date(NOW.getTime() - STALE_PENDING_PAYMENT_MS - 1000) })
      .where(eq(payment.id, stale));

    // Not yet: departure 1 Feb, expires 2 Feb 12:00 UTC.
    expect(await runExpiryJob(conn.db, new Date("2027-02-02T11:59:00Z"))).toEqual({
      expiredListings: 0,
      cancelledPayments: 1,
    });
    const after = await runExpiryJob(conn.db, new Date("2027-02-02T12:00:00Z"));
    expect(after.expiredListings).toBe(1);
    expect((await getListing(live)).status).toBe("expired");
    // Unpaid listings aren't "expired": they were never live.
    expect((await getListing(waiting)).status).toBe("pending_payment");
    expect((await getPayment(stale)).status).toBe("cancelled");
  });

  it("refuses to take payment for a trip that has ended", async () => {
    const id = await newListing();
    const late = new Date("2027-02-02T11:00:00Z");
    const res = await startListingCheckout(deps(fakeProvider().provider), alice, id, late);
    expect(res).toMatchObject({ ok: false, formError: expect.stringMatching(/date has passed/) });
  });
});

describe("Stripe", () => {
  const secret = "whsec_test_secret";
  const sign = (body: string, t: number, key = secret) =>
    `t=${t},v1=${createHmac("sha256", key).update(`${t}.${body}`).digest("hex")}`;
  const now = new Date("2027-01-10T09:00:00Z");
  const t = Math.floor(now.getTime() / 1000);

  it("accepts correctly signed webhooks", () => {
    const body = JSON.stringify({ id: "evt_1", type: "checkout.session.completed" });
    expect(verifyStripeWebhook(body, sign(body, t), secret, now)).toMatchObject({ id: "evt_1" });
  });

  it("rejects bad, missing, tampered or old signatures", () => {
    const body = JSON.stringify({ id: "evt_1" });
    expect(() => verifyStripeWebhook(body, null, secret, now)).toThrow(WebhookSignatureError);
    expect(() => verifyStripeWebhook(body, sign(body, t, "whsec_other"), secret, now)).toThrow(
      WebhookSignatureError,
    );
    expect(() => verifyStripeWebhook(`${body} `, sign(body, t), secret, now)).toThrow(
      WebhookSignatureError,
    );
    expect(() => verifyStripeWebhook(body, sign(body, t - 301), secret, now)).toThrow(/window/);
    expect(() => verifyStripeWebhook(body, "garbage", secret, now)).toThrow(WebhookSignatureError);
  });

  it("maps checkout events to payment outcomes", () => {
    const session = (extra: object) => ({
      id: "cs_1",
      metadata: { payment_id: "p1" },
      amount_total: 300,
      currency: "usd",
      payment_intent: "pi_1",
      ...extra,
    });
    const evt = (type: string, extra: object = {}) => ({
      id: "evt",
      type,
      data: { object: session(extra) },
    });
    expect(
      stripeEventToOutcome(evt("checkout.session.completed", { payment_status: "paid" })),
    ).toEqual({
      eventId: "evt",
      kind: "paid",
      paymentId: "p1",
      ref: "cs_1",
      providerPaymentRef: "pi_1",
      amountMinor: 300,
      currencyCode: "USD",
    });
    // Delayed payment methods: completed but not yet paid → wait.
    expect(
      stripeEventToOutcome(evt("checkout.session.completed", { payment_status: "unpaid" })).kind,
    ).toBe("ignored");
    expect(
      stripeEventToOutcome(
        evt("checkout.session.async_payment_succeeded", { payment_status: "paid" }),
      ).kind,
    ).toBe("paid");
    expect(stripeEventToOutcome(evt("checkout.session.async_payment_failed")).kind).toBe("failed");
    expect(stripeEventToOutcome(evt("checkout.session.expired")).kind).toBe("expired");
    expect(stripeEventToOutcome(evt("invoice.paid")).kind).toBe("ignored");
  });

  it("creates hosted checkout sessions with the fee and our payment id", async () => {
    const calls: { url: string; body: string; auth: string }[] = [];
    const fetchImpl = (async (url: string, init: RequestInit) => {
      calls.push({
        url,
        body: String(init.body),
        auth: (init.headers as Record<string, string>).Authorization,
      });
      return new Response(
        JSON.stringify({ id: "cs_test_1", url: "https://checkout.stripe.com/c/pay/cs_test_1" }),
      );
    }) as unknown as typeof fetch;
    const stripe = createStripeProvider({ secretKey: "sk_test_x", fetchImpl });
    const session = await stripe.createCheckout({
      paymentId: "p1",
      amountMinor: 300,
      currencyCode: "USD",
      description: "Listing fee: London → Lagos",
      customerEmail: "alice@example.com",
      successUrl: "https://x.test/ok",
      cancelUrl: "https://x.test/cancel",
      expiresAt: new Date("2027-01-10T10:00:00Z"),
    });
    expect(session).toEqual({
      ref: "cs_test_1",
      url: "https://checkout.stripe.com/c/pay/cs_test_1",
    });
    expect(calls[0].url).toBe("https://api.stripe.com/v1/checkout/sessions");
    expect(calls[0].auth).toBe("Bearer sk_test_x");
    const form = new URLSearchParams(calls[0].body);
    expect(form.get("line_items[0][price_data][unit_amount]")).toBe("300");
    expect(form.get("line_items[0][price_data][currency]")).toBe("usd");
    expect(form.get("metadata[payment_id]")).toBe("p1");
    expect(form.get("mode")).toBe("payment");
    expect(form.get("expires_at")).toBe(String(Date.parse("2027-01-10T10:00:00Z") / 1000));
  });

  it("reports Stripe API errors", async () => {
    const fetchImpl = (async () =>
      new Response(JSON.stringify({ error: { message: "Invalid currency" } }), {
        status: 400,
      })) as unknown as typeof fetch;
    const stripe = createStripeProvider({ secretKey: "sk_test_x", fetchImpl });
    await expect(
      stripe.createCheckout({
        paymentId: "p1",
        amountMinor: 300,
        currencyCode: "XXX",
        description: "x",
        customerEmail: "a@b.c",
        successUrl: "https://x.test",
        cancelUrl: "https://x.test",
        expiresAt: new Date(),
      }),
    ).rejects.toThrow(/Invalid currency/);
  });
});

/**
 * A stand-in for PayPal's REST API: keeps orders in memory and behaves like
 * PayPal for the calls we make (token, create, get, capture, refund, verify).
 */
function fakePaypal(opts: { declineCapture?: boolean } = {}) {
  type Amount = { value: string; currency_code: string };
  type OrderBody = {
    intent: string;
    purchase_units: {
      custom_id: string;
      reference_id: string;
      invoice_id: string;
      amount: Amount;
    }[];
    payment_source: { paypal: { experience_context: Record<string, string> } };
  };
  type Order = {
    id: string;
    status: string;
    body: OrderBody;
    captures: { id: string; status: string; amount: { value: string; currency_code: string } }[];
  };
  const orders = new Map<string, Order>();
  const byRequestId = new Map<string, string>();
  const calls: { method: string; path: string; headers: Record<string, string>; body: unknown }[] =
    [];
  let captures = 0;
  const reply = (status: number, body: unknown) =>
    new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
  const view = (o: Order) => ({
    id: o.id,
    status: o.status,
    purchase_units: [
      {
        custom_id: o.body.purchase_units[0].custom_id,
        reference_id: o.body.purchase_units[0].reference_id,
        amount: o.body.purchase_units[0].amount,
        payments: o.captures.length ? { captures: o.captures } : undefined,
      },
    ],
    links: [
      { rel: "payer-action", href: `https://www.sandbox.paypal.com/checkoutnow?token=${o.id}` },
    ],
  });

  const fetchImpl = (async (url: string, init: RequestInit) => {
    const { pathname } = new URL(url);
    const headers = (init.headers ?? {}) as Record<string, string>;
    const body =
      typeof init.body === "string" && init.body.startsWith("{")
        ? JSON.parse(init.body)
        : init.body;
    calls.push({ method: init.method ?? "GET", path: pathname, headers, body });

    if (pathname === "/v1/oauth2/token") {
      const expected = `Basic ${Buffer.from("client-id:client-secret").toString("base64")}`;
      if (headers.Authorization !== expected) return reply(401, { error: "invalid_client" });
      return reply(200, { access_token: "A21-token", expires_in: 32400 });
    }
    if (headers.Authorization !== "Bearer A21-token") return reply(401, {});

    if (pathname === "/v2/checkout/orders" && init.method === "POST") {
      const requestId = headers["PayPal-Request-Id"];
      const existing = requestId && byRequestId.get(requestId);
      if (existing) return reply(200, view(orders.get(existing)!));
      const order: Order = {
        id: `ORDER-${orders.size + 1}`,
        status: "PAYER_ACTION_REQUIRED",
        body: body as OrderBody,
        captures: [],
      };
      orders.set(order.id, order);
      if (requestId) byRequestId.set(requestId, order.id);
      return reply(201, view(order));
    }
    const orderMatch = pathname.match(/^\/v2\/checkout\/orders\/([^/]+)(\/capture)?$/);
    if (orderMatch) {
      const order = orders.get(decodeURIComponent(orderMatch[1]));
      if (!order) return reply(404, { name: "RESOURCE_NOT_FOUND" });
      if (!orderMatch[2]) return reply(200, view(order));
      if (order.status === "COMPLETED") {
        return reply(422, { details: [{ issue: "ORDER_ALREADY_CAPTURED" }] });
      }
      if (order.status !== "APPROVED") {
        return reply(422, { details: [{ issue: "ORDER_NOT_APPROVED" }] });
      }
      if (opts.declineCapture) return reply(422, { details: [{ issue: "INSTRUMENT_DECLINED" }] });
      captures++;
      order.status = "COMPLETED";
      order.captures.push({
        id: `CAPTURE-${captures}`,
        status: "COMPLETED",
        amount: order.body.purchase_units[0].amount,
      });
      return reply(201, view(order));
    }
    const refundMatch = pathname.match(/^\/v2\/payments\/captures\/([^/]+)\/refund$/);
    if (refundMatch) return reply(201, { id: `REFUND-${refundMatch[1]}`, status: "COMPLETED" });
    if (pathname === "/v1/notifications/verify-webhook-signature") {
      const ok = body.transmission_sig === "genuine" && body.webhook_id === "WH-test";
      return reply(200, { verification_status: ok ? "SUCCESS" : "FAILURE" });
    }
    return reply(404, {});
  }) as unknown as typeof fetch;

  const options = {
    clientId: "client-id",
    clientSecret: "client-secret",
    environment: "sandbox" as const,
    fetchImpl,
  };
  return {
    options,
    provider: createPaypalProvider(options),
    calls,
    orders,
    /** The buyer approves the payment on PayPal's page. */
    approve(orderId: string) {
      orders.get(orderId)!.status = "APPROVED";
    },
    get captureCount() {
      return captures;
    },
  };
}

describe("PayPal", () => {
  it("converts amounts to and from PayPal's format", () => {
    expect(toPaypalAmount(300, "USD")).toBe("3.00");
    expect(toPaypalAmount(123456, "GBP")).toBe("1234.56");
    expect(toPaypalAmount(500, "JPY")).toBe("500");
    expect(() => toPaypalAmount(300, "NGN")).toThrow(/doesn't accept NGN/);
    expect(fromPaypalAmount("12.50", "USD")).toBe(1250);
    expect(fromPaypalAmount("12.5", "usd")).toBe(1250);
    expect(fromPaypalAmount("oops", "USD")).toBeUndefined();
  });

  it("creates an order for the exact fee, tied to our payment, and sends the buyer to PayPal", async () => {
    const pp = fakePaypal();
    const id = await newListing();
    const res = await startListingCheckout(deps(pp.provider), alice, id, NOW);
    if (!res.ok) throw new Error(JSON.stringify(res));

    const order = pp.orders.get("ORDER-1")!;
    expect(res.data.url).toBe("https://www.sandbox.paypal.com/checkoutnow?token=ORDER-1");
    expect(order.body.intent).toBe("CAPTURE");
    expect(order.body.purchase_units[0]).toMatchObject({
      custom_id: res.data.paymentId,
      invoice_id: res.data.paymentId,
      amount: { currency_code: "USD", value: "3.00" },
    });
    const ctx = order.body.payment_source.paypal.experience_context;
    expect(ctx.return_url).toBe(
      `https://passengerparcel.test/dashboard/payments/${res.data.paymentId}?from=checkout`,
    );
    expect(ctx.cancel_url).toBe(
      `https://passengerparcel.test/dashboard/listings/${id}/pay?cancelled=1`,
    );
    expect(ctx.shipping_preference).toBe("NO_SHIPPING");
    const create = pp.calls.find((c) => c.path === "/v2/checkout/orders")!;
    expect(create.headers["PayPal-Request-Id"]).toBe(`order-${res.data.paymentId}`);
    expect(await getPayment(res.data.paymentId)).toMatchObject({
      provider: "paypal",
      providerRef: "ORDER-1",
      status: "pending",
    });
  });

  it("takes the money when the buyer comes back, publishes the listing, and only once", async () => {
    const pp = fakePaypal();
    const id = await newListing();
    const paymentId = await checkout(id, pp.provider);

    // Back on our return page before approving: nothing happens yet.
    expect(await reconcilePayment(deps(pp.provider), paymentId, NOW)).toBeNull();
    expect(pp.captureCount).toBe(0);

    pp.approve("ORDER-1");
    const settled = await reconcilePayment(deps(pp.provider), paymentId, NOW);
    expect(settled).toMatchObject({ result: "published", listingId: id });
    expect(pp.captureCount).toBe(1);
    expect(await getPayment(paymentId)).toMatchObject({
      status: "succeeded",
      providerPaymentRef: "CAPTURE-1",
    });
    expect((await getListing(id)).status).toBe("published");

    // Reloading the page (or the webhook arriving) doesn't capture again.
    expect(await reconcilePayment(deps(pp.provider), paymentId, NOW)).toBeNull();
    expect(pp.captureCount).toBe(1);
  });

  it("a declined card doesn't publish, and the listing can be paid again", async () => {
    const pp = fakePaypal({ declineCapture: true });
    const id = await newListing();
    const paymentId = await checkout(id, pp.provider);
    pp.approve("ORDER-1");
    expect(await reconcilePayment(deps(pp.provider), paymentId, NOW)).toMatchObject({
      result: "failed",
    });
    expect((await getPayment(paymentId)).status).toBe("failed");
    expect((await getListing(id)).status).toBe("payment_failed");
  });

  it("never charges an older order that was replaced by a new checkout", async () => {
    const pp = fakePaypal();
    const id = await newListing();
    const first = await checkout(id, pp.provider);
    await checkout(id, pp.provider);
    pp.approve("ORDER-1"); // the buyer finds the old PayPal tab and approves it
    expect(await reconcilePayment(deps(pp.provider), first, NOW)).toBeNull();
    expect(pp.captureCount).toBe(0);
  });

  it("refunds the captured payment in full, safely retried", async () => {
    const pp = fakePaypal();
    const res = await pp.provider.refund({
      providerPaymentRef: "CAPTURE-9",
      checkoutRef: "ORDER-9",
      amountMinor: 300,
      idempotencyKey: "refund-p1",
    });
    expect(res).toEqual({ refundRef: "REFUND-CAPTURE-9" });
    const call = pp.calls.find((c) => c.path.endsWith("/refund"))!;
    expect(call.headers["PayPal-Request-Id"]).toBe("refund-p1");
  });

  it("explains currencies PayPal doesn't take before anyone tries to pay", async () => {
    const id = await newListing();
    const preview = await getCheckoutPreview(conn.db, "alice", id, NOW, {
      name: "paypal",
      supportsCurrency: () => false,
    });
    expect(preview?.blocker).toMatch(/doesn’t accept USD/);
  });

  describe("webhooks", () => {
    const headers = (sig: string) =>
      new Headers({
        "paypal-auth-algo": "SHA256withRSA",
        "paypal-cert-url": "https://api.sandbox.paypal.com/v1/notifications/certs/CERT",
        "paypal-transmission-id": "t-1",
        "paypal-transmission-sig": sig,
        "paypal-transmission-time": "2027-01-10T09:00:00Z",
      });

    it("only trusts messages PayPal confirms are genuine", async () => {
      const pp = fakePaypal();
      const opts = { ...pp.options, webhookId: "WH-test" };
      const body = JSON.stringify({ id: "WH-EVT-1", event_type: "PAYMENT.CAPTURE.COMPLETED" });
      await expect(verifyPaypalWebhook(opts, body, headers("genuine"))).resolves.toMatchObject({
        id: "WH-EVT-1",
      });
      await expect(verifyPaypalWebhook(opts, body, headers("forged"))).rejects.toBeInstanceOf(
        WebhookSignatureError,
      );
      await expect(verifyPaypalWebhook(opts, body, new Headers())).rejects.toBeInstanceOf(
        WebhookSignatureError,
      );
    });

    it("an approved order asks us to capture it", () => {
      expect(
        paypalEventToAction({
          id: "WH-1",
          event_type: "CHECKOUT.ORDER.APPROVED",
          resource: { id: "ORDER-7" },
        }),
      ).toEqual({ action: "capture", orderId: "ORDER-7" });
      expect(paypalEventToAction({ id: "WH-2", event_type: "BILLING.PLAN.CREATED" })).toEqual({
        action: "ignore",
      });
    });

    it("a completed capture publishes the listing, once", async () => {
      const id = await newListing();
      const paymentId = await checkout(id, fakePaypal().provider);
      const event = {
        id: "WH-CAPTURE-1",
        event_type: "PAYMENT.CAPTURE.COMPLETED",
        resource: {
          id: "CAPTURE-55",
          status: "COMPLETED",
          custom_id: paymentId,
          amount: { value: "3.00", currency_code: "USD" },
          supplementary_data: { related_ids: { order_id: "ORDER-1" } },
        },
      };
      const action = paypalEventToAction(event);
      if (action.action !== "apply") throw new Error("expected apply");
      expect(action.outcome).toMatchObject({ kind: "paid", amountMinor: 300, paymentId });

      const first = await applyPaymentOutcome(
        conn.db,
        "paypal",
        action.outcome,
        { dedupeEvent: true },
        NOW,
      );
      expect(first).toMatchObject({ result: "published" });
      const again = await applyPaymentOutcome(
        conn.db,
        "paypal",
        action.outcome,
        { dedupeEvent: true },
        NOW,
      );
      expect(again).toEqual({ result: "duplicate_event" });
      expect(await getPayment(paymentId)).toMatchObject({ providerPaymentRef: "CAPTURE-55" });
    });

    it("a denied capture marks the payment failed", async () => {
      const id = await newListing();
      const paymentId = await checkout(id, fakePaypal().provider);
      const action = paypalEventToAction({
        id: "WH-DENY-1",
        event_type: "PAYMENT.CAPTURE.DENIED",
        resource: { id: "CAPTURE-1", status: "DECLINED", custom_id: paymentId },
      });
      if (action.action !== "apply") throw new Error("expected apply");
      expect(await applyPaymentOutcome(conn.db, "paypal", action.outcome, {}, NOW)).toEqual({
        result: "failed",
      });
    });
  });
});
