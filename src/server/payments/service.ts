import { randomUUID } from "node:crypto";
import { asSpace } from "@/lib/listing-kind";
import { aliasedTable, and, desc, eq, inArray, isNull, lt, lte, sql } from "drizzle-orm";
import type { Database } from "@/db/create-db";
import {
  city,
  country,
  currency,
  listing,
  listingEvent,
  payment,
  paymentWebhookEvent,
  riskRule,
  user,
} from "@/db/schema";
import { evaluateRisk } from "@/lib/risk-rules";
import { computeFee, type FeeQuote } from "@/lib/fees";
import { formatMoney, type ListingStatus } from "@/lib/listing-rules";
import type { ActionResult } from "@/server/listings/service";
import { isRouteAllowed } from "@/server/listings/service";
import { getActiveFeeConfig } from "./fee-config";
import type { PaymentOutcome, PaymentProvider } from "./provider";

const originCity = aliasedTable(city, "origin_city");
const destinationCity = aliasedTable(city, "destination_city");

/** How long a checkout page stays open. Stripe allows 30 minutes to 24 hours. */
export const CHECKOUT_WINDOW_MINUTES = 60;
/** Don't take payment for a listing that would expire within this time. */
export const MIN_TIME_LEFT_TO_PAY_MS = 2 * 60 * 60 * 1000;
/** Pending payments older than this are marked cancelled by the cleanup job. */
export const STALE_PENDING_PAYMENT_MS = 3 * 60 * 60 * 1000;

const PAYABLE_STATUSES: readonly ListingStatus[] = ["pending_payment", "payment_failed"];

export type PaymentDeps = { db: Database; provider: PaymentProvider; siteUrl: string };

const fail = (formError: string) => ({ ok: false, formError }) as const;

/** e.g. "London → Lagos · Fri, 15 Jan 2027" */
function listingTitle(origin: string, destination: string, departureDate: string) {
  const date = new Date(`${departureDate}T00:00:00Z`).toLocaleDateString("en-GB", {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
  return `${origin} → ${destination} · ${date}`;
}

async function loadOwnListing(db: Database, userId: string, listingId: string) {
  const [row] = await db
    .select({
      listing,
      minorUnits: currency.minorUnits,
      originName: originCity.name,
      destinationName: destinationCity.name,
      originCountryName: sql<string>`(select ${country.name} from ${country} where ${country.code} = ${listing.originCountry})`,
      destinationCountryName: sql<string>`(select ${country.name} from ${country} where ${country.code} = ${listing.destinationCountry})`,
    })
    .from(listing)
    .innerJoin(currency, eq(currency.code, listing.currencyCode))
    .innerJoin(originCity, eq(originCity.id, listing.originCityId))
    .innerJoin(destinationCity, eq(destinationCity.id, listing.destinationCityId))
    // Luggage space only: a parcel request is never charged.
    .where(
      and(eq(listing.id, listingId), eq(listing.publisherId, userId), eq(listing.kind, "space")),
    );
  return row ? { ...row, listing: asSpace(row.listing) } : null;
}

export type CheckoutPreview = {
  listingId: string;
  slug: string;
  title: string;
  status: ListingStatus;
  capacityKg: number;
  pricePerKgMinor: number;
  currencyCode: string;
  minorUnits: number;
  quote: FeeQuote | null;
  /** Why payment can't start right now, in plain words. Null if it can. */
  blocker: string | null;
};

/** What the publisher sees before paying: the fee breakdown, or why they can't pay yet. */
/** Fees apply but no payment provider is connected: say so plainly and take nothing. */
export const PAYMENTS_CLOSED =
  "We can’t take payments yet, so this listing can’t be published right now. You haven’t been charged. Your listing is saved, and you can publish it here once payments open.";

export async function getCheckoutPreview(
  db: Database,
  userId: string,
  listingId: string,
  now = new Date(),
  provider?: Pick<PaymentProvider, "name" | "supportsCurrency"> | null,
  /** During the free launch period fee and currency checks don't apply. */
  opts: { free?: boolean } = {},
): Promise<CheckoutPreview | null> {
  const row = await loadOwnListing(db, userId, listingId);
  if (!row) return null;
  const l = row.listing;
  const config = await getActiveFeeConfig(db, now);
  const quote = config
    ? computeFee(
        {
          capacityKg: l.capacityKg,
          pricePerKgMinor: l.pricePerKgMinor,
          currencyCode: l.currencyCode,
        },
        config,
      )
    : null;

  let blocker: string | null = null;
  if (!PAYABLE_STATUSES.includes(l.status)) {
    blocker = "This listing doesn’t need a payment.";
  } else if (l.isDemo) {
    blocker = "Sample listings can’t be paid for.";
  } else if (l.expiresAt.getTime() - now.getTime() < MIN_TIME_LEFT_TO_PAY_MS) {
    blocker = "This trip’s date has passed, so it can’t be published. Post a new listing instead.";
  } else if (opts.free) {
    // No fee, so the fee and provider checks below don't apply.
  } else if (!config) {
    blocker = PAYMENTS_CLOSED;
  } else if (!quote?.available) {
    blocker = `Listing fees can’t be paid in ${l.currencyCode}. Edit the listing and choose US dollars, Canadian dollars or British pounds.`;
  } else if (provider?.supportsCurrency && !provider.supportsCurrency(l.currencyCode)) {
    blocker = `Our payment provider doesn’t accept ${l.currencyCode}. Edit the listing to use another currency, such as USD.`;
  }
  if (!blocker && !(await isRouteAllowed(db, l.originCountry, l.destinationCountry))) {
    blocker = "Listings on this route are paused at the moment, so it can’t be published.";
  }

  return {
    listingId: l.id,
    slug: l.slug,
    title: listingTitle(row.originName, row.destinationName, l.departureDate),
    status: l.status,
    capacityKg: l.capacityKg,
    pricePerKgMinor: l.pricePerKgMinor,
    currencyCode: l.currencyCode,
    minorUnits: row.minorUnits,
    quote,
    blocker,
  };
}

/**
 * Creates a payment record and a provider checkout for the listing fee.
 * Any older unfinished checkout for the same listing is cancelled first, so a
 * listing has at most one open checkout at a time.
 */
export async function startListingCheckout(
  deps: PaymentDeps,
  payer: { id: string; email: string },
  listingId: string,
  now = new Date(),
): Promise<ActionResult<{ url: string; paymentId: string }>> {
  const { db, provider, siteUrl } = deps;
  const preview = await getCheckoutPreview(db, payer.id, listingId, now, provider);
  if (!preview) return fail("Listing not found.");
  if (preview.blocker) return fail(preview.blocker);
  const quote = preview.quote;
  if (!quote?.available) return fail("Payments aren’t available for this listing.");

  const paymentId = randomUUID();
  const description = `Listing fee: ${preview.title}`;

  const replaced = await db.transaction(async (tx) => {
    const old = await tx
      .update(payment)
      .set({ status: "cancelled", failureReason: "replaced_by_new_checkout" })
      .where(and(eq(payment.listingId, listingId), eq(payment.status, "pending")))
      .returning({ ref: payment.providerRef, provider: payment.provider });
    if (preview.status === "payment_failed") {
      await tx.update(listing).set({ status: "pending_payment" }).where(eq(listing.id, listingId));
      await tx.insert(listingEvent).values({
        listingId,
        actorId: payer.id,
        actorType: "publisher",
        fromStatus: "payment_failed",
        toStatus: "pending_payment",
        reason: "retrying payment",
      });
    }
    await tx.insert(payment).values({
      id: paymentId,
      listingId,
      userId: payer.id,
      provider: provider.name,
      amountMinor: quote.feeMinor,
      currencyCode: quote.currencyCode,
      feeConfigVersion: quote.configVersion,
      breakdown: {
        ...quote,
        capacityKg: preview.capacityKg,
        pricePerKgMinor: preview.pricePerKgMinor,
      } satisfies StoredBreakdown,
      purpose: "listing_fee",
      status: "pending",
      description,
    });
    return old;
  });
  for (const old of replaced) {
    if (old.ref && old.provider === provider.name) await provider.cancelCheckout(old.ref);
  }

  try {
    const session = await provider.createCheckout({
      paymentId,
      amountMinor: quote.feeMinor,
      currencyCode: quote.currencyCode,
      description,
      customerEmail: payer.email,
      successUrl: `${siteUrl}/dashboard/payments/${paymentId}?from=checkout`,
      cancelUrl: `${siteUrl}/dashboard/listings/${listingId}/pay?cancelled=1`,
      expiresAt: new Date(now.getTime() + CHECKOUT_WINDOW_MINUTES * 60 * 1000),
    });
    await db
      .update(payment)
      .set({ providerRef: session.ref, checkoutUrl: session.url })
      .where(eq(payment.id, paymentId));
    return { ok: true, data: { url: session.url, paymentId } };
  } catch (err) {
    console.error("[payments] checkout creation failed:", err);
    await db
      .update(payment)
      .set({ status: "failed", failureReason: "checkout_unavailable" })
      .where(eq(payment.id, paymentId));
    return fail("We couldn’t open the payment page. Please try again in a minute.");
  }
}

export type SettleResult =
  | { result: "published"; paymentId: string; listingId: string; userId: string | null }
  | { result: "held_for_review"; paymentId: string; listingId: string; flags: string[] }
  | { result: "recorded"; paymentId: string; note: string }
  | { result: "failed" | "cancelled" | "unchanged" | "duplicate_event" | "unknown_payment" }
  | { result: "amount_mismatch"; paymentId: string };

/**
 * Applies a provider notification (webhook, return-page check or test
 * checkout). Safe to call more than once for the same payment: only the first
 * call changes anything. Payment and listing are updated in one transaction.
 *
 * A paid fee publishes the listing (spec acceptance 5). Risk-based moderation
 * (M7) will route flagged listings to review here instead.
 */
export async function applyPaymentOutcome(
  db: Database,
  providerName: string,
  outcome: PaymentOutcome,
  opts: { dedupeEvent?: boolean } = {},
  now = new Date(),
): Promise<SettleResult> {
  if (outcome.kind === "ignored") return { result: "unchanged" };

  return db.transaction(async (tx) => {
    if (opts.dedupeEvent) {
      const inserted = await tx
        .insert(paymentWebhookEvent)
        .values({ provider: providerName, eventId: outcome.eventId, type: outcome.kind })
        .onConflictDoNothing()
        .returning({ eventId: paymentWebhookEvent.eventId });
      if (inserted.length === 0) return { result: "duplicate_event" } as const;
    }

    const where = outcome.paymentId
      ? eq(payment.id, outcome.paymentId)
      : outcome.ref
        ? eq(payment.providerRef, outcome.ref)
        : undefined;
    if (!where || (outcome.paymentId && !/^[0-9a-f-]{36}$/i.test(outcome.paymentId))) {
      return { result: "unknown_payment" } as const;
    }
    const [p] = await tx
      .select()
      .from(payment)
      .where(and(where, eq(payment.provider, providerName)))
      .for("update");
    if (!p) return { result: "unknown_payment" } as const;

    if (outcome.kind === "expired" || outcome.kind === "failed") {
      if (p.status !== "pending") return { result: "unchanged" } as const;
      const status = outcome.kind === "expired" ? "cancelled" : "failed";
      await tx
        .update(payment)
        .set({ status, failureReason: outcome.failureReason ?? outcome.kind })
        .where(eq(payment.id, p.id));
      if (status === "failed" && p.listingId) {
        const [l] = await tx
          .select({ status: listing.status })
          .from(listing)
          .where(eq(listing.id, p.listingId));
        if (l?.status === "pending_payment") {
          await tx
            .update(listing)
            .set({ status: "payment_failed" })
            .where(eq(listing.id, p.listingId));
          await tx.insert(listingEvent).values({
            listingId: p.listingId,
            actorType: "system",
            fromStatus: "pending_payment",
            toStatus: "payment_failed",
            reason: `payment ${p.id} failed`,
          });
        }
      }
      return { result: status } as const;
    }

    // Paid.
    if (p.status === "succeeded" || p.status === "refunded")
      return { result: "unchanged" } as const;
    if (
      (outcome.amountMinor !== undefined && outcome.amountMinor !== p.amountMinor) ||
      (outcome.currencyCode !== undefined && outcome.currencyCode !== p.currencyCode)
    ) {
      await tx
        .update(payment)
        .set({
          reviewNote: `Provider reported ${outcome.amountMinor} ${outcome.currencyCode}; expected ${p.amountMinor} ${p.currencyCode}. Not published.`,
        })
        .where(eq(payment.id, p.id));
      return { result: "amount_mismatch", paymentId: p.id } as const;
    }

    const [l] = p.listingId
      ? await tx.select().from(listing).where(eq(listing.id, p.listingId)).for("update")
      : [];
    let reviewNote: string | null = null;
    let publish = false;
    if (!l) reviewNote = "Paid, but the listing no longer exists. Refund due.";
    else if (!PAYABLE_STATUSES.includes(l.status)) {
      reviewNote =
        l.status === "published" || l.status === "pending_moderation"
          ? "Paid twice for the same listing. Refund this payment."
          : `Paid, but the listing was already ${l.status.replaceAll("_", " ")}. Refund due.`;
    } else if (l.expiresAt <= now) {
      reviewNote = "Paid after the trip date passed. Refund due.";
    } else publish = true;

    await tx
      .update(payment)
      .set({
        status: "succeeded",
        paidAt: now,
        failureReason: null,
        reviewNote,
        providerPaymentRef: outcome.providerPaymentRef ?? p.providerPaymentRef,
        providerRef: p.providerRef ?? outcome.ref ?? null,
      })
      .where(eq(payment.id, p.id));

    if (!publish || !l) return { result: "recorded", paymentId: p.id, note: reviewNote! } as const;

    const flags = await publishOrHold(tx, l, `listing fee paid (payment ${p.id})`, now);
    if (flags.length) {
      return { result: "held_for_review", paymentId: p.id, listingId: l.id, flags } as const;
    }
    return { result: "published", paymentId: p.id, listingId: l.id, userId: p.userId } as const;
  });
}

export type Tx = Parameters<Parameters<Database["transaction"]>[0]>[0];

/** The risk rules a listing matches now (empty: none). Both kinds of listing. */
export async function listingRiskFlags(
  tx: Tx,
  l: typeof listing.$inferSelect,
  now: Date,
): Promise<string[]> {
  const rules = await tx
    .select({ kind: riskRule.kind, value: riskRule.value, enabled: riskRule.enabled })
    .from(riskRule)
    .where(eq(riskRule.enabled, true));
  const [publisher] = await tx
    .select({ createdAt: user.createdAt })
    .from(user)
    .where(eq(user.id, l.publisherId));
  return evaluateRisk(rules, {
    text: [l.itemName, l.description, l.routeNotes, l.airlineName].filter(Boolean).join(" | "),
    originCountry: l.originCountry,
    destinationCountry: l.destinationCountry,
    accountCreatedAt: publisher?.createdAt ?? now,
    capacityKg: l.capacityKg,
    now,
  });
}

/**
 * Puts a listing live, or holds it for review if a risk rule matches
 * (PLAN.md decision 9). Returns the matching flags (empty: published).
 */
export async function publishOrHold(
  tx: Tx,
  l: typeof listing.$inferSelect,
  reason: string,
  now: Date,
): Promise<string[]> {
  const flags = await listingRiskFlags(tx, l, now);
  const to = flags.length ? ("pending_moderation" as const) : ("published" as const);
  await tx
    .update(listing)
    .set({
      status: to,
      riskFlags: flags,
      ...(to === "published" ? { publishedAt: l.publishedAt ?? now } : {}),
    })
    .where(eq(listing.id, l.id));
  await tx.insert(listingEvent).values({
    listingId: l.id,
    actorType: "system",
    fromStatus: l.status,
    toStatus: to,
    reason: flags.length ? `${reason}; held for review: ${flags.join(", ")}` : reason,
  });
  return flags;
}

export type FreePublishResult = {
  listingId: string;
  userId: string;
  title: string;
  slug: string;
  heldForReview: boolean;
};

/**
 * Free launch period: publishes the listing without a fee, through the same
 * checks and risk review as a paid one. No payment record is created.
 */
export async function publishFreeListing(
  db: Database,
  userId: string,
  listingId: string,
  /** The running launch offer, or null when fees apply. */
  trial: { endsAt: Date | null } | null,
  now = new Date(),
): Promise<ActionResult<FreePublishResult>> {
  if (!trial || (trial.endsAt && now.getTime() >= trial.endsAt.getTime())) {
    return fail(
      "The free trial has ended, so this listing wasn’t published. Refresh the page to see the listing fee.",
    );
  }
  const preview = await getCheckoutPreview(db, userId, listingId, now, null, { free: true });
  if (!preview) return fail("Listing not found.");
  if (preview.blocker) return fail(preview.blocker);

  return db.transaction(async (tx) => {
    const [l] = await tx
      .select()
      .from(listing)
      .where(and(eq(listing.id, listingId), eq(listing.publisherId, userId)))
      .for("update");
    if (!l || !PAYABLE_STATUSES.includes(l.status)) {
      return fail("This listing doesn’t need publishing any more.");
    }
    // Close any checkout opened before, so it can't be paid as well.
    await tx
      .update(payment)
      .set({ status: "cancelled", failureReason: "replaced_by_new_checkout" })
      .where(and(eq(payment.listingId, listingId), eq(payment.status, "pending")));
    const flags = await publishOrHold(tx, l, "published free (launch period)", now);
    return {
      ok: true as const,
      data: {
        listingId: l.id,
        userId,
        title: preview.title,
        slug: l.slug,
        heldForReview: flags.length > 0,
      },
    };
  });
}

/** If the webhook hasn't arrived yet, ask the provider directly. */
export async function reconcilePayment(
  deps: Pick<PaymentDeps, "db" | "provider">,
  paymentId: string,
  now = new Date(),
): Promise<SettleResult | null> {
  const [p] = await deps.db.select().from(payment).where(eq(payment.id, paymentId));
  if (!p || p.status !== "pending" || !p.providerRef || p.provider !== deps.provider.name) {
    return null;
  }
  const outcome = await deps.provider.retrieveCheckout(p.providerRef).catch(() => null);
  if (!outcome || outcome.kind === "ignored") return null;
  return applyPaymentOutcome(deps.db, deps.provider.name, { ...outcome, paymentId }, {}, now);
}

/** The fee quote as shown before payment, plus the listing figures it was based on. */
export type StoredBreakdown = FeeQuote & { capacityKg: number; pricePerKgMinor: number };

export type PaymentRow = {
  id: string;
  listingId: string | null;
  listingSlug: string | null;
  listingStatus: ListingStatus | null;
  description: string;
  amountMinor: number;
  currencyCode: string;
  minorUnits: number;
  status: (typeof payment.$inferSelect)["status"];
  purpose: (typeof payment.$inferSelect)["purpose"];
  provider: string;
  providerPaymentRef: string | null;
  breakdown: StoredBreakdown;
  feeConfigVersion: number;
  failureReason: string | null;
  createdAt: Date;
  paidAt: Date | null;
};

function paymentSelect() {
  return {
    id: payment.id,
    listingId: payment.listingId,
    listingSlug: listing.slug,
    listingStatus: listing.status,
    description: payment.description,
    amountMinor: payment.amountMinor,
    currencyCode: payment.currencyCode,
    minorUnits: sql<number>`coalesce(${currency.minorUnits}, 2)`,
    status: payment.status,
    purpose: payment.purpose,
    provider: payment.provider,
    providerPaymentRef: payment.providerPaymentRef,
    breakdown: sql<StoredBreakdown>`${payment.breakdown}`,
    feeConfigVersion: payment.feeConfigVersion,
    failureReason: payment.failureReason,
    createdAt: payment.createdAt,
    paidAt: payment.paidAt,
  };
}

/** Payment history for the account page. Unopened checkouts that were replaced are hidden. */
export async function getUserPayments(db: Database, userId: string): Promise<PaymentRow[]> {
  return db
    .select(paymentSelect())
    .from(payment)
    .leftJoin(listing, eq(listing.id, payment.listingId))
    .leftJoin(currency, eq(currency.code, payment.currencyCode))
    .where(
      and(
        eq(payment.userId, userId),
        sql`not (${payment.status} = 'cancelled' and ${payment.failureReason} = 'replaced_by_new_checkout')`,
      ),
    )
    .orderBy(desc(payment.createdAt));
}

export async function getUserPayment(
  db: Database,
  userId: string,
  paymentId: string,
): Promise<PaymentRow | null> {
  if (!/^[0-9a-f-]{36}$/i.test(paymentId)) return null;
  const [row] = await db
    .select(paymentSelect())
    .from(payment)
    .leftJoin(listing, eq(listing.id, payment.listingId))
    .leftJoin(currency, eq(currency.code, payment.currencyCode))
    .where(and(eq(payment.id, paymentId), eq(payment.userId, userId)));
  return row ?? null;
}

/** For the test checkout page: the payment and who it belongs to. */
export async function getPaymentForTestCheckout(db: Database, paymentId: string) {
  if (!/^[0-9a-f-]{36}$/i.test(paymentId)) return null;
  const [row] = await db
    .select({
      id: payment.id,
      userId: payment.userId,
      provider: payment.provider,
      status: payment.status,
      amountMinor: payment.amountMinor,
      currencyCode: payment.currencyCode,
      minorUnits: sql<number>`coalesce(${currency.minorUnits}, 2)`,
      description: payment.description,
      listingId: payment.listingId,
    })
    .from(payment)
    .leftJoin(currency, eq(currency.code, payment.currencyCode))
    .where(eq(payment.id, paymentId));
  return row ?? null;
}

/** Details for the "your listing is live" email. */
export async function getReceiptEmailData(db: Database, paymentId: string) {
  const [row] = await db
    .select({
      email: user.email,
      name: user.name,
      slug: listing.slug,
      description: payment.description,
      amountMinor: payment.amountMinor,
      currencyCode: payment.currencyCode,
      minorUnits: sql<number>`coalesce(${currency.minorUnits}, 2)`,
      paidAt: payment.paidAt,
    })
    .from(payment)
    .innerJoin(user, eq(user.id, payment.userId))
    .innerJoin(listing, eq(listing.id, payment.listingId))
    .leftJoin(currency, eq(currency.code, payment.currencyCode))
    .where(eq(payment.id, paymentId));
  if (!row) return null;
  return { ...row, amount: formatMoney(row.amountMinor, row.currencyCode, row.minorUnits) };
}

// ---------------------------------------------------------------------------
// Scheduled job
// ---------------------------------------------------------------------------

const EXPIRABLE: ListingStatus[] = ["published", "paused", "pending_moderation"];

/**
 * Marks listings whose departure date has ended as expired, and cancels
 * checkouts nobody finished. Run daily (see /api/cron/expire). Search and
 * listing pages already hide ended listings by date, so a late run never
 * shows stale listings; this keeps statuses and history accurate.
 */
export async function runExpiryJob(db: Database, now = new Date()) {
  return db.transaction(async (tx) => {
    // Paid listings that ended before anyone reviewed them were never live:
    // flag their fees for a refund on the admin revenue page.
    const unreviewed = await tx
      .select({ id: listing.id })
      .from(listing)
      .where(
        and(
          eq(listing.status, "pending_moderation"),
          isNull(listing.publishedAt),
          lte(listing.expiresAt, now),
        ),
      );
    if (unreviewed.length) {
      await tx
        .update(payment)
        .set({
          reviewNote:
            "The listing ended before it was reviewed, so it was never live. Refund this fee.",
        })
        .where(
          and(
            inArray(
              payment.listingId,
              unreviewed.map((l) => l.id),
            ),
            eq(payment.status, "succeeded"),
            isNull(payment.reviewNote),
          ),
        );
    }

    const expired = await tx
      .update(listing)
      .set({ status: "expired" })
      .where(and(inArray(listing.status, EXPIRABLE), lte(listing.expiresAt, now)))
      .returning({ id: listing.id });
    // The previous status isn't returned by UPDATE, so record the event generically.
    if (expired.length) {
      await tx.insert(listingEvent).values(
        expired.map((l) => ({
          listingId: l.id,
          actorType: "system",
          toStatus: "expired" as const,
          reason: "departure date has passed",
        })),
      );
    }
    const cancelled = await tx
      .update(payment)
      .set({ status: "cancelled", failureReason: "checkout_not_completed" })
      .where(
        and(
          eq(payment.status, "pending"),
          lt(payment.createdAt, new Date(now.getTime() - STALE_PENDING_PAYMENT_MS)),
        ),
      )
      .returning({ id: payment.id });
    return { expiredListings: expired.length, cancelledPayments: cancelled.length };
  });
}
