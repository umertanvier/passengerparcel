import {
  aliasedTable,
  and,
  count,
  countDistinct,
  desc,
  eq,
  gte,
  ilike,
  inArray,
  isNull,
  or,
  sql,
} from "drizzle-orm";
import { z } from "zod";
import type { Database } from "@/db/create-db";
import {
  auditLog,
  city,
  currency,
  listing,
  listingEvent,
  payment,
  report,
  riskRule,
  session,
  user,
} from "@/db/schema";
import { canTransition, formatMoney, type ListingStatus } from "@/lib/listing-rules";
import { cleanRiskRuleValue, validateRiskRule, type RiskRuleKind } from "@/lib/risk-rules";
import {
  hasPermission,
  ROLE_NAMES,
  type Permission,
  type RoleName,
} from "@/server/auth/permissions";
import type { ActionResult } from "@/server/listings/service";
import type { PaymentProvider } from "@/server/payments/provider";

/** The signed-in staff member doing something. */
export type Staff = { id: string; email: string; role: string };

type Tx = Parameters<Parameters<Database["transaction"]>[0]>[0];
type Executor = Database | Tx;

const fail = (formError: string) => ({ ok: false as const, formError });

function denied(staff: Staff, permission: Permission) {
  return hasPermission(staff.role, permission)
    ? null
    : fail("You don’t have permission to do that.");
}

/** Records a staff action. Every change in this file writes one. */
export async function audit(
  db: Executor,
  staff: Pick<Staff, "id" | "email">,
  entry: {
    action: string;
    targetType: string;
    targetId: string;
    reason?: string | null;
    details?: Record<string, unknown>;
  },
  now = new Date(),
) {
  await db.insert(auditLog).values({
    actorId: staff.id,
    actorEmail: staff.email,
    action: entry.action,
    targetType: entry.targetType,
    targetId: entry.targetId,
    reason: entry.reason ?? null,
    details: entry.details ?? null,
    createdAt: now,
  });
}

const reasonText = z
  .string()
  .trim()
  .min(3, "Give a short reason (it’s kept in the audit log).")
  .max(500);

const originCity = aliasedTable(city, "origin_city");
const destinationCity = aliasedTable(city, "destination_city");

const labelDate = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "UTC",
});

/** A trip's departure date, or a parcel request's needed-by date, as YYYY-MM-DD. */
const listingDate = sql<string>`coalesce(${listing.departureDate}, ${listing.neededByDate})::text`;

function routeLabel(r: { origin: string; destination: string; departureDate: string }) {
  return `${r.origin} → ${r.destination}, ${labelDate.format(new Date(`${r.departureDate}T00:00:00Z`))}`;
}

// ---------------------------------------------------------------------------
// Reports (public)
// ---------------------------------------------------------------------------

export const REPORT_REASONS = {
  prohibited_items: "Prohibited or dangerous items",
  scam_or_fraud: "Scam or fraud",
  fake_or_misleading: "Fake or misleading listing",
  contact_misuse: "Misuse of contact details",
  harassment_or_offensive: "Harassment or offensive content",
  other: "Something else",
} as const;
export type ReportReason = keyof typeof REPORT_REASONS;

export const MAX_REPORTS_PER_DAY = 10;
/** Independent open reports that hold a live listing for review automatically. */
export const AUTO_HOLD_REPORTS = 3;

const reportInput = z.object({
  listingId: z.uuid(),
  about: z.enum(["listing", "user"]),
  reason: z.enum(Object.keys(REPORT_REASONS) as [ReportReason, ...ReportReason[]], {
    error: "Choose a reason.",
  }),
  details: z.string().trim().max(1000, "Keep it under 1,000 characters.").optional(),
  reporterEmail: z
    .union([z.literal(""), z.email("Enter a valid email or leave it empty.")])
    .optional(),
});
export type ReportInput = z.input<typeof reportInput>;

/**
 * A visitor reports a listing, or the person who posted it. Rate limited per
 * visitor; repeating the same report is accepted quietly. Several independent
 * reports hold a live listing for review until staff look at it.
 */
export async function createReport(
  db: Database,
  input: ReportInput,
  ctx: { reporterId?: string | null; reporterHash: string; now?: Date },
): Promise<ActionResult<{ autoHeld: boolean }>> {
  const now = ctx.now ?? new Date();
  const parsed = reportInput.safeParse(input);
  if (!parsed.success) {
    const fieldErrors: Record<string, string> = {};
    for (const issue of parsed.error.issues) fieldErrors[String(issue.path[0])] ??= issue.message;
    return { ok: false, fieldErrors };
  }
  const d = parsed.data;
  if (d.reason === "other" && !d.details) {
    return { ok: false, fieldErrors: { details: "Tell us what’s wrong." } };
  }

  const [l] = await db
    .select({
      id: listing.id,
      publisherId: listing.publisherId,
      status: listing.status,
      isDemo: listing.isDemo,
      slug: listing.slug,
      departureDate: listingDate,
      origin: originCity.name,
      destination: destinationCity.name,
      publisherName: user.name,
    })
    .from(listing)
    .innerJoin(originCity, eq(originCity.id, listing.originCityId))
    .innerJoin(destinationCity, eq(destinationCity.id, listing.destinationCityId))
    .innerJoin(user, eq(user.id, listing.publisherId))
    .where(eq(listing.id, d.listingId));
  if (!l) return fail("We couldn’t find that listing.");
  if (l.isDemo) return fail("This is a sample listing, so there’s nothing to report.");
  if (ctx.reporterId && ctx.reporterId === l.publisherId) {
    return fail(
      "You can’t report your own listing. You can edit or remove it from your dashboard.",
    );
  }

  const since = new Date(now.getTime() - 86_400_000);
  const [recent] = await db
    .select({ n: count() })
    .from(report)
    .where(and(eq(report.reporterHash, ctx.reporterHash), gte(report.createdAt, since)));
  if (recent.n >= MAX_REPORTS_PER_DAY) {
    return fail(
      "You’ve sent a lot of reports today. Please try again tomorrow, or use the contact page.",
    );
  }

  const targetCondition =
    d.about === "listing" ? eq(report.listingId, l.id) : eq(report.targetUserId, l.publisherId);
  const [duplicate] = await db
    .select({ id: report.id })
    .from(report)
    .where(
      and(
        eq(report.reporterHash, ctx.reporterHash),
        eq(report.targetType, d.about),
        targetCondition,
        eq(report.status, "open"),
      ),
    )
    .limit(1);
  if (duplicate) return { ok: true, data: { autoHeld: false } };

  const label = routeLabel(l);
  await db.insert(report).values({
    targetType: d.about,
    listingId: l.id,
    targetUserId: d.about === "user" ? l.publisherId : null,
    targetLabel:
      d.about === "listing" ? `Listing: ${label}` : `${l.publisherName} (posted ${label})`,
    reason: d.reason,
    details: d.details || null,
    reporterId: ctx.reporterId ?? null,
    reporterEmail: d.reporterEmail || null,
    reporterHash: ctx.reporterHash,
    createdAt: now,
  });

  // Hold a live listing once enough different people have reported it.
  let autoHeld = false;
  if (l.status === "published") {
    const [reporters] = await db
      .select({ n: countDistinct(report.reporterHash) })
      .from(report)
      .where(and(eq(report.listingId, l.id), eq(report.status, "open")));
    if (
      reporters.n >= AUTO_HOLD_REPORTS &&
      canTransition("published", "pending_moderation", "system")
    ) {
      await db.transaction(async (tx) => {
        const held = await tx
          .update(listing)
          .set({ status: "pending_moderation", riskFlags: [`reports:${reporters.n}`] })
          .where(and(eq(listing.id, l.id), eq(listing.status, "published")))
          .returning({ id: listing.id });
        if (held.length) {
          await tx.insert(listingEvent).values({
            listingId: l.id,
            actorType: "system",
            fromStatus: "published",
            toStatus: "pending_moderation",
            reason: `held for review after ${reporters.n} reports`,
            createdAt: now,
          });
          autoHeld = true;
        }
      });
    }
  }
  return { ok: true, data: { autoHeld } };
}

// ---------------------------------------------------------------------------
// Reports (staff)
// ---------------------------------------------------------------------------

const reporterUser = aliasedTable(user, "reporter_user");

export async function listReports(
  db: Database,
  opts: { status?: "open" | "actioned" | "dismissed"; limit?: number } = {},
) {
  return db
    .select({
      id: report.id,
      targetType: report.targetType,
      targetLabel: report.targetLabel,
      listingId: report.listingId,
      listingSlug: listing.slug,
      listingStatus: listing.status,
      targetUserId: report.targetUserId,
      conversationId: report.conversationId,
      reason: report.reason,
      details: report.details,
      reporterName: reporterUser.name,
      reporterEmail: sql<string | null>`coalesce(${reporterUser.email}, ${report.reporterEmail})`,
      status: report.status,
      resolutionNote: report.resolutionNote,
      resolvedAt: report.resolvedAt,
      createdAt: report.createdAt,
    })
    .from(report)
    .leftJoin(listing, eq(listing.id, report.listingId))
    .leftJoin(reporterUser, eq(reporterUser.id, report.reporterId))
    .where(opts.status ? eq(report.status, opts.status) : undefined)
    .orderBy(opts.status === "open" ? report.createdAt : desc(report.createdAt))
    .limit(opts.limit ?? 100);
}

export async function resolveReport(
  db: Database,
  staff: Staff,
  reportId: string,
  outcome: "actioned" | "dismissed",
  note: string,
  now = new Date(),
): Promise<ActionResult> {
  const no = denied(staff, "report:review");
  if (no) return no;
  const reason = reasonText.safeParse(note);
  if (!reason.success) return { ok: false, fieldErrors: { note: reason.error.issues[0].message } };
  return db.transaction(async (tx) => {
    const updated = await tx
      .update(report)
      .set({
        status: outcome,
        resolutionNote: reason.data,
        resolvedById: staff.id,
        resolvedAt: now,
      })
      .where(and(eq(report.id, reportId), eq(report.status, "open")))
      .returning({ id: report.id });
    if (!updated.length) return fail("This report was already handled.");
    await audit(
      tx,
      staff,
      {
        action: `report.${outcome}`,
        targetType: "report",
        targetId: reportId,
        reason: reason.data,
      },
      now,
    );
    return { ok: true };
  });
}

/** Marks every open report about a listing as handled, e.g. after removing it. */
async function closeReportsForListing(
  tx: Tx,
  staff: Staff,
  listingId: string,
  note: string,
  now: Date,
) {
  await tx
    .update(report)
    .set({ status: "actioned", resolutionNote: note, resolvedById: staff.id, resolvedAt: now })
    .where(and(eq(report.listingId, listingId), eq(report.status, "open")));
}

// ---------------------------------------------------------------------------
// Moderation queue and listing actions
// ---------------------------------------------------------------------------

export async function listModerationQueue(db: Database) {
  const rows = await db
    .select({
      id: listing.id,
      slug: listing.slug,
      origin: originCity.name,
      destination: destinationCity.name,
      originCountry: listing.originCountry,
      destinationCountry: listing.destinationCountry,
      departureDate: listingDate,
      kind: listing.kind,
      itemName: listing.itemName,
      capacityKg: listing.capacityKg,
      pricePerKgMinor: listing.pricePerKgMinor,
      budgetMinor: listing.budgetMinor,
      currencyCode: listing.currencyCode,
      minorUnits: sql<number>`coalesce((select c.minor_units from ${currency} c where c.code = "listing"."currency_code"), 2)`,
      airlineName: listing.airlineName,
      description: listing.description,
      routeNotes: listing.routeNotes,
      riskFlags: listing.riskFlags,
      publishedAt: listing.publishedAt,
      expiresAt: listing.expiresAt,
      updatedAt: listing.updatedAt,
      publisherId: user.id,
      publisherName: user.name,
      publisherEmail: user.email,
      publisherSince: user.createdAt,
      openReports: sql<number>`(select count(*)::int from ${report} r where r.listing_id = "listing"."id" and r.status = 'open')`,
    })
    .from(listing)
    .innerJoin(originCity, eq(originCity.id, listing.originCityId))
    .innerJoin(destinationCity, eq(destinationCity.id, listing.destinationCityId))
    .innerJoin(user, eq(user.id, listing.publisherId))
    .where(eq(listing.status, "pending_moderation"))
    .orderBy(listingDate);
  return rows;
}

type ListingNotice = {
  listingId: string;
  slug: string;
  label: string;
  publisherEmail: string;
  /** Luggage space listing or parcel request, for the email's wording and links. */
  kind: "space" | "request";
  /** True when this approval made the listing live for the first time. */
  firstPublish: boolean;
};

async function lockListing(tx: Tx, listingId: string) {
  const [l] = await tx
    .select({
      id: listing.id,
      slug: listing.slug,
      kind: listing.kind,
      status: listing.status,
      publishedAt: listing.publishedAt,
      departureDate: listingDate,
      origin: originCity.name,
      destination: destinationCity.name,
      publisherEmail: user.email,
    })
    .from(listing)
    .innerJoin(originCity, eq(originCity.id, listing.originCityId))
    .innerJoin(destinationCity, eq(destinationCity.id, listing.destinationCityId))
    .innerJoin(user, eq(user.id, listing.publisherId))
    .where(eq(listing.id, listingId))
    .for("update", { of: listing });
  return l;
}

/** Approve a listing waiting for review: it goes live. */
export async function approveListing(
  db: Database,
  staff: Staff,
  listingId: string,
  note: string | undefined,
  now = new Date(),
): Promise<ActionResult<ListingNotice>> {
  const no = denied(staff, "listing:moderate");
  if (no) return no;
  return db.transaction(async (tx) => {
    const l = await lockListing(tx, listingId);
    if (!l) return fail("Listing not found.");
    if (l.status !== "pending_moderation")
      return fail("This listing isn’t waiting for review any more.");
    await tx
      .update(listing)
      .set({ status: "published", publishedAt: l.publishedAt ?? now })
      .where(eq(listing.id, l.id));
    await tx.insert(listingEvent).values({
      listingId: l.id,
      actorId: staff.id,
      actorType: "admin",
      fromStatus: "pending_moderation",
      toStatus: "published",
      reason: note?.trim() || "approved in review",
      createdAt: now,
    });
    await tx
      .update(report)
      .set({
        status: "dismissed",
        resolutionNote: "Listing approved in review",
        resolvedById: staff.id,
        resolvedAt: now,
      })
      .where(
        and(
          eq(report.listingId, l.id),
          eq(report.status, "open"),
          eq(report.targetType, "listing"),
        ),
      );
    await audit(
      tx,
      staff,
      {
        action: "listing.approve",
        targetType: "listing",
        targetId: l.id,
        reason: note?.trim() || null,
      },
      now,
    );
    return {
      ok: true,
      data: {
        listingId: l.id,
        slug: l.slug,
        label: routeLabel(l),
        publisherEmail: l.publisherEmail,
        kind: l.kind,
        firstPublish: !l.publishedAt,
      },
    };
  });
}

export type RefundOutcome = { refunded: string[]; failed: string[] };

/**
 * Reject a listing waiting for review. If it was never live, every fee paid
 * for it is refunded in full (PLAN.md decision: full refund only when staff
 * reject it in moderation).
 */
export async function rejectListing(
  deps: { db: Database; provider: PaymentProvider | null },
  staff: Staff,
  listingId: string,
  rawReason: string,
  now = new Date(),
): Promise<ActionResult<ListingNotice & RefundOutcome>> {
  const { db } = deps;
  const no = denied(staff, "listing:moderate");
  if (no) return no;
  const reason = reasonText.safeParse(rawReason);
  if (!reason.success)
    return { ok: false, fieldErrors: { reason: reason.error.issues[0].message } };

  const result = await db.transaction(async (tx) => {
    const l = await lockListing(tx, listingId);
    if (!l) return fail("Listing not found.");
    if (l.status !== "pending_moderation")
      return fail("This listing isn’t waiting for review any more.");
    await tx.update(listing).set({ status: "removed_by_admin" }).where(eq(listing.id, l.id));
    await tx.insert(listingEvent).values({
      listingId: l.id,
      actorId: staff.id,
      actorType: "admin",
      fromStatus: "pending_moderation",
      toStatus: "removed_by_admin",
      reason: reason.data,
      createdAt: now,
    });
    await closeReportsForListing(tx, staff, l.id, `Listing rejected: ${reason.data}`, now);
    await audit(
      tx,
      staff,
      { action: "listing.reject", targetType: "listing", targetId: l.id, reason: reason.data },
      now,
    );
    return { ok: true as const, l };
  });
  if (!result.ok) return result;
  const { l } = result;

  const refunds: RefundOutcome = { refunded: [], failed: [] };
  if (!l.publishedAt) {
    const paid = await db
      .select({
        id: payment.id,
        provider: payment.provider,
        providerRef: payment.providerRef,
        providerPaymentRef: payment.providerPaymentRef,
        amountMinor: payment.amountMinor,
        currencyCode: payment.currencyCode,
      })
      .from(payment)
      .where(
        and(
          eq(payment.listingId, l.id),
          eq(payment.status, "succeeded"),
          isNull(payment.refundedAt),
        ),
      );
    for (const p of paid) {
      const outcome = await refundPayment(deps, staff, p, now);
      (outcome.ok ? refunds.refunded : refunds.failed).push(outcome.amount);
    }
  }
  return {
    ok: true,
    data: {
      listingId: l.id,
      slug: l.slug,
      label: routeLabel(l),
      publisherEmail: l.publisherEmail,
      kind: l.kind,
      firstPublish: false,
      ...refunds,
    },
  };
}

/** Refunds one payment in full. A failure is flagged on the payment for follow-up. */
async function refundPayment(
  deps: { db: Database; provider: PaymentProvider | null },
  staff: Staff,
  p: {
    id: string;
    provider: string;
    providerRef: string | null;
    providerPaymentRef: string | null;
    amountMinor: number;
    currencyCode: string;
  },
  now: Date,
): Promise<{ ok: boolean; amount: string }> {
  const { db, provider } = deps;
  const [cur] = await db
    .select({ minorUnits: currency.minorUnits })
    .from(currency)
    .where(eq(currency.code, p.currencyCode));
  const amount = formatMoney(p.amountMinor, p.currencyCode, cur?.minorUnits ?? 2);
  try {
    if (!provider) throw new Error("no payment provider is configured");
    if (p.provider !== provider.name) {
      throw new Error(`paid through ${p.provider}, but the active provider is ${provider.name}`);
    }
    const { refundRef } = await provider.refund({
      providerPaymentRef: p.providerPaymentRef,
      checkoutRef: p.providerRef ?? "",
      amountMinor: p.amountMinor,
      idempotencyKey: `refund_${p.id}`,
    });
    await db.transaction(async (tx) => {
      await tx
        .update(payment)
        .set({ status: "refunded", refundRef, refundedAt: now, reviewNote: null })
        .where(eq(payment.id, p.id));
      await audit(
        tx,
        staff,
        {
          action: "payment.refund",
          targetType: "payment",
          targetId: p.id,
          details: { amount, refundRef },
        },
        now,
      );
    });
    return { ok: true, amount };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    await db
      .update(payment)
      .set({
        reviewNote: `Refund failed after rejection: ${message}. Refund it in the provider dashboard.`,
      })
      .where(eq(payment.id, p.id));
    await audit(
      db,
      staff,
      {
        action: "payment.refund_failed",
        targetType: "payment",
        targetId: p.id,
        details: { amount, error: message },
      },
      now,
    );
    return { ok: false, amount };
  }
}

export type AdminListingAction = "hold" | "remove" | "restore";

/**
 * Staff actions on any listing:
 *   hold     hide it for review (the publisher can't undo this)
 *   remove   take it down for breaking the rules (no refund once it has been live)
 *   restore  put a removed or held listing back live
 */
export async function adminListingAction(
  db: Database,
  staff: Staff,
  listingId: string,
  action: AdminListingAction,
  rawReason: string,
  now = new Date(),
): Promise<ActionResult<ListingNotice & { to: ListingStatus }>> {
  const no = denied(staff, "listing:moderate");
  if (no) return no;
  const reason = reasonText.safeParse(rawReason);
  if (!reason.success)
    return { ok: false, fieldErrors: { reason: reason.error.issues[0].message } };
  const to: ListingStatus =
    action === "hold"
      ? "pending_moderation"
      : action === "remove"
        ? "removed_by_admin"
        : "published";

  return db.transaction(async (tx) => {
    const l = await lockListing(tx, listingId);
    if (!l) return fail("Listing not found.");
    if (action === "restore" && !l.publishedAt) {
      return fail("This listing was never live. Approve it from the review queue instead.");
    }
    if (action === "remove" && l.status === "pending_moderation" && !l.publishedAt) {
      return fail(
        "This listing is waiting for its first review. Reject it from the review queue, which also refunds the fee.",
      );
    }
    if (!canTransition(l.status, to, "admin")) {
      return fail(`A listing that is ${l.status.replaceAll("_", " ")} can’t be changed that way.`);
    }
    await tx
      .update(listing)
      .set({ status: to, ...(action === "hold" ? { riskFlags: ["staff_hold"] } : {}) })
      .where(eq(listing.id, l.id));
    await tx.insert(listingEvent).values({
      listingId: l.id,
      actorId: staff.id,
      actorType: "admin",
      fromStatus: l.status,
      toStatus: to,
      reason: reason.data,
      createdAt: now,
    });
    if (action === "remove")
      await closeReportsForListing(tx, staff, l.id, `Listing removed: ${reason.data}`, now);
    await audit(
      tx,
      staff,
      {
        action: `listing.${action}`,
        targetType: "listing",
        targetId: l.id,
        reason: reason.data,
        details: { from: l.status, to },
      },
      now,
    );
    return {
      ok: true,
      data: {
        listingId: l.id,
        slug: l.slug,
        label: routeLabel(l),
        publisherEmail: l.publisherEmail,
        kind: l.kind,
        firstPublish: false,
        to,
      },
    };
  });
}

/** Listing search for staff: any status, by route, slug or publisher email. */
export async function searchListingsForStaff(
  db: Database,
  opts: { q?: string; status?: ListingStatus; limit?: number } = {},
) {
  const q = opts.q?.trim();
  const like = q ? `%${q.replace(/[%_\\]/g, "\\$&")}%` : null;
  return db
    .select({
      id: listing.id,
      slug: listing.slug,
      kind: listing.kind,
      status: listing.status,
      origin: originCity.name,
      destination: destinationCity.name,
      departureDate: listingDate,
      capacityKg: listing.capacityKg,
      isDemo: listing.isDemo,
      riskFlags: listing.riskFlags,
      publisherId: user.id,
      publisherEmail: user.email,
      publisherBanned: user.banned,
      createdAt: listing.createdAt,
      openReports: sql<number>`(select count(*)::int from ${report} r where r.listing_id = "listing"."id" and r.status = 'open')`,
    })
    .from(listing)
    .innerJoin(originCity, eq(originCity.id, listing.originCityId))
    .innerJoin(destinationCity, eq(destinationCity.id, listing.destinationCityId))
    .innerJoin(user, eq(user.id, listing.publisherId))
    .where(
      and(
        opts.status ? eq(listing.status, opts.status) : undefined,
        like
          ? or(
              ilike(listing.slug, like),
              ilike(listing.itemName, like),
              ilike(user.email, like),
              ilike(originCity.name, like),
              ilike(destinationCity.name, like),
            )
          : undefined,
      ),
    )
    .orderBy(desc(listing.createdAt))
    .limit(opts.limit ?? 50);
}

export async function getListingHistory(db: Database, listingId: string) {
  return db
    .select({
      id: listingEvent.id,
      actorType: listingEvent.actorType,
      fromStatus: listingEvent.fromStatus,
      toStatus: listingEvent.toStatus,
      reason: listingEvent.reason,
      createdAt: listingEvent.createdAt,
    })
    .from(listingEvent)
    .where(eq(listingEvent.listingId, listingId))
    .orderBy(desc(listingEvent.createdAt))
    .limit(50);
}

// ---------------------------------------------------------------------------
// Users
// ---------------------------------------------------------------------------

export function isSuspended(
  u: { banned: boolean | null; banExpires: Date | null },
  now = new Date(),
) {
  return Boolean(u.banned) && (!u.banExpires || u.banExpires > now);
}

export async function searchUsers(db: Database, opts: { q?: string; limit?: number } = {}) {
  const q = opts.q?.trim();
  const like = q ? `%${q.replace(/[%_\\]/g, "\\$&")}%` : null;
  return db
    .select({
      id: user.id,
      name: user.name,
      email: user.email,
      emailVerified: user.emailVerified,
      role: user.role,
      banned: user.banned,
      banReason: user.banReason,
      banExpires: user.banExpires,
      createdAt: user.createdAt,
      listings: sql<number>`(select count(*)::int from ${listing} l where l.publisher_id = "user"."id")`,
      openReports: sql<number>`(select count(*)::int from ${report} r where r.status = 'open' and (r.target_user_id = "user"."id" or r.listing_id in (select l.id from ${listing} l where l.publisher_id = "user"."id")))`,
    })
    .from(user)
    .where(like ? or(ilike(user.email, like), ilike(user.name, like)) : undefined)
    .orderBy(desc(user.createdAt))
    .limit(opts.limit ?? 50);
}

export async function getUserForStaff(db: Database, userId: string) {
  const [u] = await searchUsersById(db, userId);
  if (!u) return null;
  const [listings, reports, history] = await Promise.all([
    searchListingsForStaff(db, { q: u.email, limit: 50 }).then((rows) =>
      rows.filter((r) => r.publisherId === u.id),
    ),
    db
      .select({
        id: report.id,
        targetType: report.targetType,
        targetLabel: report.targetLabel,
        reason: report.reason,
        details: report.details,
        status: report.status,
        createdAt: report.createdAt,
      })
      .from(report)
      .where(
        or(
          eq(report.targetUserId, u.id),
          inArray(
            report.listingId,
            db.select({ id: listing.id }).from(listing).where(eq(listing.publisherId, u.id)),
          ),
        ),
      )
      .orderBy(desc(report.createdAt))
      .limit(50),
    db
      .select()
      .from(auditLog)
      .where(and(eq(auditLog.targetType, "user"), eq(auditLog.targetId, u.id)))
      .orderBy(desc(auditLog.createdAt))
      .limit(50),
  ]);
  return { user: u, listings, reports, history };
}

function searchUsersById(db: Database, id: string) {
  return db
    .select({
      id: user.id,
      name: user.name,
      email: user.email,
      emailVerified: user.emailVerified,
      role: user.role,
      banned: user.banned,
      banReason: user.banReason,
      banExpires: user.banExpires,
      createdAt: user.createdAt,
    })
    .from(user)
    .where(eq(user.id, id));
}

/** Suspend an account: signs them out, hides their listings, stops their alerts. */
export async function suspendUser(
  db: Database,
  staff: Staff,
  userId: string,
  opts: { reason: string; days: number | null },
  now = new Date(),
): Promise<ActionResult> {
  const no = denied(staff, "user:ban");
  if (no) return no;
  const reason = reasonText.safeParse(opts.reason);
  if (!reason.success)
    return { ok: false, fieldErrors: { reason: reason.error.issues[0].message } };
  if (opts.days !== null && (!Number.isInteger(opts.days) || opts.days < 1 || opts.days > 365)) {
    return { ok: false, fieldErrors: { days: "Choose 1–365 days, or no end date." } };
  }
  if (userId === staff.id) return fail("You can’t suspend your own account.");
  return db.transaction(async (tx) => {
    const [target] = await tx.select({ role: user.role }).from(user).where(eq(user.id, userId));
    if (!target) return fail("User not found.");
    if (target.role !== "user" && staff.role !== "admin") {
      return fail("Only an admin can suspend a staff account.");
    }
    const banExpires = opts.days ? new Date(now.getTime() + opts.days * 86_400_000) : null;
    await tx
      .update(user)
      .set({ banned: true, banReason: reason.data, banExpires })
      .where(eq(user.id, userId));
    await tx.delete(session).where(eq(session.userId, userId));
    await audit(
      tx,
      staff,
      {
        action: "user.suspend",
        targetType: "user",
        targetId: userId,
        reason: reason.data,
        details: { until: banExpires?.toISOString() ?? "no end date" },
      },
      now,
    );
    return { ok: true };
  });
}

export async function unsuspendUser(
  db: Database,
  staff: Staff,
  userId: string,
  rawReason: string,
  now = new Date(),
): Promise<ActionResult> {
  const no = denied(staff, "user:ban");
  if (no) return no;
  const reason = reasonText.safeParse(rawReason);
  if (!reason.success)
    return { ok: false, fieldErrors: { reason: reason.error.issues[0].message } };
  return db.transaction(async (tx) => {
    const updated = await tx
      .update(user)
      .set({ banned: false, banReason: null, banExpires: null })
      .where(and(eq(user.id, userId), eq(user.banned, true)))
      .returning({ id: user.id });
    if (!updated.length) return fail("This account isn’t suspended.");
    await audit(
      tx,
      staff,
      { action: "user.unsuspend", targetType: "user", targetId: userId, reason: reason.data },
      now,
    );
    return { ok: true };
  });
}

export async function setUserRole(
  db: Database,
  staff: Staff,
  userId: string,
  role: string,
  rawReason: string,
  now = new Date(),
): Promise<ActionResult> {
  const no = denied(staff, "user:set-role");
  if (no) return no;
  if (!ROLE_NAMES.includes(role as RoleName)) return fail("Unknown role.");
  if (userId === staff.id) return fail("You can’t change your own role. Ask another admin.");
  const reason = reasonText.safeParse(rawReason);
  if (!reason.success)
    return { ok: false, fieldErrors: { reason: reason.error.issues[0].message } };
  return db.transaction(async (tx) => {
    const [target] = await tx.select({ role: user.role }).from(user).where(eq(user.id, userId));
    if (!target) return fail("User not found.");
    if (target.role === role)
      return fail(`They’re already ${role === "admin" ? "an" : "a"} ${role}.`);
    await tx.update(user).set({ role }).where(eq(user.id, userId));
    // Sign them out so the new role applies straight away.
    await tx.delete(session).where(eq(session.userId, userId));
    await audit(
      tx,
      staff,
      {
        action: "user.set_role",
        targetType: "user",
        targetId: userId,
        reason: reason.data,
        details: { from: target.role, to: role },
      },
      now,
    );
    return { ok: true };
  });
}

// ---------------------------------------------------------------------------
// Risk rules
// ---------------------------------------------------------------------------

export async function listRiskRules(db: Database) {
  return db.select().from(riskRule).orderBy(riskRule.kind, riskRule.value);
}

export async function createRiskRule(
  db: Database,
  staff: Staff,
  input: { kind: string; value: string; note?: string },
  now = new Date(),
): Promise<ActionResult> {
  const no = denied(staff, "settings:manage");
  if (no) return no;
  if (!["keyword", "route", "new_account"].includes(input.kind)) return fail("Choose a rule type.");
  const kind = input.kind as RiskRuleKind;
  const problem = validateRiskRule(kind, input.value);
  if (problem) return { ok: false, fieldErrors: { value: problem } };
  const value = cleanRiskRuleValue(kind, input.value);
  const [existing] = await db
    .select({ id: riskRule.id })
    .from(riskRule)
    .where(and(eq(riskRule.kind, kind), eq(riskRule.value, value)));
  if (existing) return { ok: false, fieldErrors: { value: "That rule already exists." } };
  return db.transaction(async (tx) => {
    const [created] = await tx
      .insert(riskRule)
      .values({ kind, value, note: input.note?.trim() || null, createdById: staff.id })
      .returning({ id: riskRule.id });
    await audit(
      tx,
      staff,
      {
        action: "risk_rule.create",
        targetType: "risk_rule",
        targetId: created.id,
        details: { kind, value },
      },
      now,
    );
    return { ok: true };
  });
}

export async function setRiskRuleEnabled(
  db: Database,
  staff: Staff,
  ruleId: string,
  enabled: boolean,
  now = new Date(),
): Promise<ActionResult> {
  const no = denied(staff, "settings:manage");
  if (no) return no;
  return db.transaction(async (tx) => {
    const updated = await tx
      .update(riskRule)
      .set({ enabled })
      .where(eq(riskRule.id, ruleId))
      .returning({ kind: riskRule.kind, value: riskRule.value });
    if (!updated.length) return fail("Rule not found.");
    await audit(
      tx,
      staff,
      {
        action: enabled ? "risk_rule.enable" : "risk_rule.disable",
        targetType: "risk_rule",
        targetId: ruleId,
        details: updated[0],
      },
      now,
    );
    return { ok: true };
  });
}

export async function deleteRiskRule(
  db: Database,
  staff: Staff,
  ruleId: string,
  now = new Date(),
): Promise<ActionResult> {
  const no = denied(staff, "settings:manage");
  if (no) return no;
  return db.transaction(async (tx) => {
    const deleted = await tx
      .delete(riskRule)
      .where(eq(riskRule.id, ruleId))
      .returning({ kind: riskRule.kind, value: riskRule.value });
    if (!deleted.length) return fail("Rule not found.");
    await audit(
      tx,
      staff,
      {
        action: "risk_rule.delete",
        targetType: "risk_rule",
        targetId: ruleId,
        details: deleted[0],
      },
      now,
    );
    return { ok: true };
  });
}

// ---------------------------------------------------------------------------
// Audit log
// ---------------------------------------------------------------------------

export const AUDIT_PAGE_SIZE = 50;

export async function listAuditLog(db: Database, opts: { page?: number; action?: string } = {}) {
  const page = Math.max(1, opts.page ?? 1);
  return db
    .select()
    .from(auditLog)
    .where(
      opts.action
        ? ilike(auditLog.action, `${opts.action.replace(/[%_\\]/g, "\\$&")}%`)
        : undefined,
    )
    .orderBy(desc(auditLog.createdAt), desc(auditLog.id))
    .limit(AUDIT_PAGE_SIZE + 1)
    .offset((page - 1) * AUDIT_PAGE_SIZE);
}
