import { and, count, desc, eq, inArray, sql } from "drizzle-orm";
import { z } from "zod";
import type { Database } from "@/db/create-db";
import { country, currency, listing, routeRule } from "@/db/schema";
import { isSupportedCurrency, parseRate, SUPPORTED_CURRENCIES } from "@/lib/currency";
import { validateTrial, type LaunchTrial } from "@/lib/launch-offer";
import type { FeeRule } from "@/lib/fees";
import { hasPermission } from "@/server/auth/permissions";
import type { ActionResult } from "@/server/listings/service";
import { audit, type Staff } from "@/server/moderation/service";
import { createFeeConfigVersion, getActiveFeeConfig } from "@/server/payments/fee-config";
import {
  getExchangeRate,
  getLaunchTrial,
  RATE_KEY,
  TRIAL_KEY,
  writeSetting,
} from "@/server/payments/pricing-settings";

/**
 * Countries, routes and fees (spec §8.3, §12.2). Admin only; every change is
 * audited and keeps a review note, because enabling a route is a compliance
 * decision.
 */

const fail = (formError: string) => ({ ok: false as const, formError });
const note = z.string().trim().min(5, "Add a review note (at least 5 characters).").max(500);
const code = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^[A-Z]{2}$/, "Use a 2-letter country code.");

function denied(staff: Staff) {
  return hasPermission(staff.role, "settings:manage")
    ? null
    : fail("Only admins can change platform settings.");
}

export async function listCountriesForAdmin(db: Database, now = new Date()) {
  return db
    .select({
      code: country.code,
      name: country.name,
      listingsEnabled: country.listingsEnabled,
      reviewedAt: country.reviewedAt,
      reviewedBy: country.reviewedBy,
      reviewNote: country.reviewNote,
      liveListings: sql<number>`(select count(*)::int from ${listing} l where l.status = 'published' and l.is_demo = false and l.expires_at > ${now.toISOString()} and (l.origin_country = "country"."code" or l.destination_country = "country"."code"))`,
    })
    .from(country)
    .orderBy(desc(country.listingsEnabled), country.name);
}

export async function listRouteRules(db: Database) {
  return db.select().from(routeRule).orderBy(routeRule.originCountry, routeRule.destinationCountry);
}

export async function setCountryEnabled(
  db: Database,
  staff: Staff,
  input: { code: string; enabled: boolean; note: string },
  now = new Date(),
): Promise<ActionResult<{ liveListings: number }>> {
  const no = denied(staff);
  if (no) return no;
  const c = code.safeParse(input.code);
  if (!c.success) return fail(c.error.issues[0].message);
  const n = note.safeParse(input.note);
  if (!n.success) return { ok: false, fieldErrors: { note: n.error.issues[0].message } };
  return db.transaction(async (tx) => {
    const updated = await tx
      .update(country)
      .set({
        listingsEnabled: input.enabled,
        reviewedAt: now,
        reviewedBy: staff.email,
        reviewNote: n.data,
      })
      .where(eq(country.code, c.data))
      .returning({ code: country.code });
    if (!updated.length) return fail(`Unknown country code ${c.data}.`);
    await audit(
      tx,
      staff,
      {
        action: input.enabled ? "country.enable" : "country.disable",
        targetType: "country",
        targetId: c.data,
        reason: n.data,
      },
      now,
    );
    const [live] = await tx
      .select({ n: count() })
      .from(listing)
      .where(
        and(
          eq(listing.status, "published"),
          eq(listing.isDemo, false),
          sql`${listing.expiresAt} > ${now.toISOString()}`,
          sql`(${listing.originCountry} = ${c.data} or ${listing.destinationCountry} = ${c.data})`,
        ),
      );
    return { ok: true, data: { liveListings: live.n } };
  });
}

export async function setRouteRule(
  db: Database,
  staff: Staff,
  input: {
    origin: string;
    destination: string;
    status: "enabled" | "disabled" | "clear";
    note: string;
  },
  now = new Date(),
): Promise<ActionResult> {
  const no = denied(staff);
  if (no) return no;
  const o = code.safeParse(input.origin);
  const d = code.safeParse(input.destination);
  if (!o.success || !d.success) return fail("Use 2-letter country codes, e.g. GB and NG.");
  if (o.data === d.data) return fail("Origin and destination must be different countries.");
  const n = note.safeParse(input.note);
  if (!n.success) return { ok: false, fieldErrors: { note: n.error.issues[0].message } };
  const known = await db
    .select({ code: country.code })
    .from(country)
    .where(sql`${country.code} in (${o.data}, ${d.data})`);
  if (known.length !== 2) return fail("Unknown country code.");

  return db.transaction(async (tx) => {
    const pair = and(eq(routeRule.originCountry, o.data), eq(routeRule.destinationCountry, d.data));
    if (input.status === "clear") {
      const removed = await tx.delete(routeRule).where(pair).returning({ id: routeRule.id });
      if (!removed.length) return fail("There’s no rule for that route.");
    } else {
      await tx
        .insert(routeRule)
        .values({
          originCountry: o.data,
          destinationCountry: d.data,
          status: input.status,
          reviewNote: n.data,
          reviewedBy: staff.email,
          reviewedAt: now,
        })
        .onConflictDoUpdate({
          target: [routeRule.originCountry, routeRule.destinationCountry],
          set: {
            status: input.status,
            reviewNote: n.data,
            reviewedBy: staff.email,
            reviewedAt: now,
          },
        });
    }
    await audit(
      tx,
      staff,
      {
        action: `route.${input.status === "clear" ? "clear" : input.status === "enabled" ? "enable" : "disable"}`,
        targetType: "route",
        targetId: `${o.data}-${d.data}`,
        reason: n.data,
      },
      now,
    );
    return { ok: true };
  });
}

/** Currencies a fee rule can be added for. */
export async function listCurrencies(db: Database) {
  return db
    .select({ code: currency.code, name: currency.name, minorUnits: currency.minorUnits })
    .from(currency)
    .where(and(eq(currency.enabled, true), inArray(currency.code, [...SUPPORTED_CURRENCIES])))
    .orderBy(desc(currency.code)); // USD first
}

/**
 * Saves a new fee configuration version. Old versions are kept, and payments
 * keep pointing at the version they were charged under.
 */
export async function updateFeeSettings(
  db: Database,
  staff: Staff,
  input: { percentBp: number; currencyRules: Record<string, FeeRule>; note: string },
  now = new Date(),
): Promise<ActionResult<{ version: number }>> {
  const no = denied(staff);
  if (no) return no;
  const n = note.safeParse(input.note);
  if (!n.success) return { ok: false, fieldErrors: { note: n.error.issues[0].message } };
  if (Object.keys(input.currencyRules).length === 0) {
    return fail("Keep at least one currency, or nobody can pay to publish a listing.");
  }
  const unsupported = Object.keys(input.currencyRules).find((c) => !isSupportedCurrency(c));
  if (unsupported) return fail(`${unsupported} isn’t supported. Fees can be in USD, CAD and GBP.`);
  const current = await getActiveFeeConfig(db);
  if (
    current &&
    current.percentBp === input.percentBp &&
    JSON.stringify(sortKeys(current.currencyRules)) ===
      JSON.stringify(sortKeys(input.currencyRules))
  ) {
    return fail("Nothing changed.");
  }
  const created = await createFeeConfigVersion(db, {
    percentBp: input.percentBp,
    currencyRules: input.currencyRules,
    createdBy: staff.email,
    note: n.data,
    effectiveFrom: now,
  });
  if (!created.ok) return fail(created.problems.join(" "));
  await audit(
    db,
    staff,
    {
      action: "fees.update",
      targetType: "fee_configuration",
      targetId: String(created.version),
      reason: n.data,
      details: {
        from: current
          ? {
              version: current.version,
              percentBp: current.percentBp,
              currencies: Object.keys(current.currencyRules).length,
            }
          : null,
        to: { percentBp: input.percentBp, currencies: Object.keys(input.currencyRules).length },
      },
    },
    now,
  );
  return { ok: true, data: { version: created.version } };
}

function sortKeys(rules: Record<string, FeeRule>) {
  return Object.fromEntries(
    Object.keys(rules)
      .sort()
      .map((k) => [k, { minMinor: rules[k].minMinor, maxMinor: rules[k].maxMinor }]),
  );
}

/**
 * Changes the launch trial. Listings published free stay published and are
 * never charged afterwards: the dates only decide what publishing costs now.
 */
export async function updateLaunchTrial(
  db: Database,
  staff: Staff,
  input: LaunchTrial & { note: string },
  now = new Date(),
): Promise<ActionResult> {
  const no = denied(staff);
  if (no) return no;
  const n = note.safeParse(input.note);
  if (!n.success) return { ok: false, fieldErrors: { note: n.error.issues[0].message } };
  const trial: LaunchTrial = {
    enabled: input.enabled,
    startDate: input.startDate,
    endDate: input.endDate,
    timeZone: input.timeZone,
  };
  const problems = validateTrial(trial);
  if (Object.keys(problems).length) return { ok: false, fieldErrors: problems };
  return db.transaction(async (tx) => {
    const from = await getLaunchTrial(tx);
    await writeSetting(tx, TRIAL_KEY, trial, now);
    await audit(
      tx,
      staff,
      {
        action: "trial.update",
        targetType: "platform_setting",
        targetId: TRIAL_KEY,
        reason: n.data,
        details: { from, to: trial },
      },
      now,
    );
    return { ok: true as const };
  });
}

/** Changes the USD–CAD rate used for approximate figures. No stored amount changes. */
export async function updateExchangeRate(
  db: Database,
  staff: Staff,
  input: { usdToCad: string; source: string; asOf: string; note: string },
  now = new Date(),
): Promise<ActionResult> {
  const no = denied(staff);
  if (no) return no;
  const n = note.safeParse(input.note);
  const usdToCad = input.usdToCad.trim();
  const source = input.source.trim().slice(0, 80);
  const fieldErrors: Record<string, string> = {};
  if (!n.success) fieldErrors.note = n.error.issues[0].message;
  if (parseRate(usdToCad) === null) {
    fieldErrors.usdToCad = "Enter Canadian dollars for one US dollar, e.g. 1.4371.";
  }
  if (source.length < 3) fieldErrors.source = "Say where the rate comes from.";
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.asOf) || !(Date.parse(input.asOf) <= now.getTime())) {
    fieldErrors.asOf = "Enter the date of the rate. It can’t be in the future.";
  }
  if (!n.success || Object.keys(fieldErrors).length) return { ok: false, fieldErrors };
  const rate = { usdToCad, source, asOf: input.asOf };
  return db.transaction(async (tx) => {
    const from = await getExchangeRate(tx);
    await writeSetting(tx, RATE_KEY, rate, now);
    await audit(
      tx,
      staff,
      {
        action: "exchange_rate.update",
        targetType: "platform_setting",
        targetId: RATE_KEY,
        reason: n.data,
        details: { from, to: rate },
      },
      now,
    );
    return { ok: true as const };
  });
}
