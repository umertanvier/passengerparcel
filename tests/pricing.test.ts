import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { asc, eq, sql } from "drizzle-orm";
import { createDb, type DbConnection } from "@/db/create-db";
import { auditLog, feeConfiguration, platformSetting, user } from "@/db/schema";
import {
  convertMinor,
  DEFAULT_EXCHANGE_RATE,
  SUPPORTED_CURRENCIES,
  isSupportedCurrency,
  parseRate,
} from "@/lib/currency";
import { computeFee } from "@/lib/fees";
import {
  LAUNCH_OFFER_TEXT,
  LAUNCH_TRIAL,
  startOfDay,
  trialDays,
  trialEndLabel,
  trialLastDayLabel,
  trialPhase,
  trialWindow,
  validateTrial,
} from "@/lib/launch-offer";
import { formatMoney } from "@/lib/listing-rules";
import { updateExchangeRate, updateFeeSettings, updateLaunchTrial } from "@/server/admin/settings";
import type { Staff } from "@/server/moderation/service";
import { paypalSupportsCurrency, toPaypalAmount } from "@/server/payments/paypal";
import {
  getActiveTrial,
  getExchangeRate,
  getLaunchTrial,
} from "@/server/payments/pricing-settings";

const admin: Staff = { id: "ada", email: "ada@example.com", role: "admin" };
const moderator: Staff = { id: "mo", email: "mo@example.com", role: "moderator" };
const at = (iso: string) => new Date(iso);

describe("the launch offer", () => {
  const dated = { ...LAUNCH_TRIAL, endDate: "2026-12-25" };

  it("has no end date by default, so it never expires on its own", () => {
    expect(LAUNCH_TRIAL.endDate).toBeNull();
    expect(trialDays(LAUNCH_TRIAL)).toBeNull();
    expect(trialWindow(LAUNCH_TRIAL)).toEqual({
      startsAt: at("2026-12-13T00:00:00Z"),
      endsAt: null,
    });
    expect(trialEndLabel(LAUNCH_TRIAL)).toBeNull();
    for (const iso of ["2026-12-25T00:00:00Z", "2027-06-01T00:00:00Z", "2030-01-01T00:00:00Z"]) {
      expect(trialPhase(LAUNCH_TRIAL, at(iso)), iso).toBe("active");
    }
    expect(LAUNCH_OFFER_TEXT).not.toMatch(/\d/); // Never a date.
  });

  it("can still be given an end date by an admin", () => {
    expect(trialDays(dated)).toBe(12);
    expect(trialWindow(dated)).toEqual({
      startsAt: at("2026-12-13T00:00:00Z"),
      endsAt: at("2026-12-25T00:00:00Z"),
    });
    expect(trialEndLabel(dated)).toBe("25 December 2026 at 00:00 UTC");
    expect(trialLastDayLabel(dated)).toBe("24 December 2026");
  });

  it("starts and stops at the exact moment", () => {
    const phase = (iso: string) => trialPhase(dated, at(iso));
    expect(phase("2026-12-12T23:59:59.999Z")).toBe("upcoming");
    expect(phase("2026-12-13T00:00:00Z")).toBe("active");
    expect(phase("2026-12-24T23:59:59.999Z")).toBe("active");
    expect(phase("2026-12-25T00:00:00Z")).toBe("ended");
    expect(trialPhase({ ...LAUNCH_TRIAL, enabled: false }, at("2026-12-14T00:00:00Z"))).toBe("off");
  });

  it("follows the chosen time zone, including daylight saving", () => {
    expect(startOfDay("2026-12-18", "America/Toronto")).toEqual(at("2026-12-18T05:00:00Z"));
    expect(startOfDay("2026-07-01", "America/Toronto")).toEqual(at("2026-07-01T04:00:00Z"));
    expect(startOfDay("2026-12-18", "Asia/Karachi")).toEqual(at("2026-12-17T19:00:00Z"));
    expect(startOfDay("2026-12-18", "Asia/Kolkata")).toEqual(at("2026-12-17T18:30:00Z"));
    // The day the clocks go forward in London starts at midnight GMT.
    expect(startOfDay("2027-03-28", "Europe/London")).toEqual(at("2027-03-28T00:00:00Z"));
    expect(startOfDay("2027-03-29", "Europe/London")).toEqual(at("2027-03-28T23:00:00Z"));
  });

  it("refuses impossible dates", () => {
    expect(validateTrial(LAUNCH_TRIAL)).toEqual({});
    expect(validateTrial({ ...LAUNCH_TRIAL, endDate: "2026-12-25" })).toEqual({});
    expect(validateTrial({ ...LAUNCH_TRIAL, endDate: "2026-12-13" })).toHaveProperty("endDate");
    expect(validateTrial({ ...LAUNCH_TRIAL, startDate: "2026-02-30" })).toHaveProperty("startDate");
    expect(validateTrial({ ...LAUNCH_TRIAL, timeZone: "Mars/Base" })).toHaveProperty("timeZone");
  });
});

describe("USD, CAD and GBP", () => {
  it("supports only those three for new listings, all of them payable by PayPal", () => {
    expect(["USD", "CAD", "GBP", "AED", "PKR"].filter(isSupportedCurrency)).toEqual([
      "USD",
      "CAD",
      "GBP",
    ]);
    expect(SUPPORTED_CURRENCIES.every(paypalSupportsCurrency)).toBe(true);
    // PayPal can't charge in these, so listings can't be priced in them.
    expect(["AED", "PKR"].some(paypalSupportsCurrency)).toBe(false);
  });

  it("converts with whole-number arithmetic, rounding half up", () => {
    const rate = { usdToCad: "1.4371" };
    expect(convertMinor(1000, "USD", "CAD", rate)).toBe(1437);
    expect(convertMinor(5000, "USD", "CAD", rate)).toBe(7186); // 7185.5 rounds up
    expect(convertMinor(1437, "CAD", "USD", rate)).toBe(1000);
    expect(convertMinor(1, "CAD", "USD", rate)).toBe(1);
    expect(convertMinor(999, "CAD", "CAD", rate)).toBe(999);
    expect(convertMinor(9_007_199_254_740, "USD", "CAD", rate)).toBe(12_944_246_048_987);
  });

  it("accepts only believable rates", () => {
    expect(parseRate(DEFAULT_EXCHANGE_RATE.usdToCad)).not.toBeNull();
    for (const bad of ["", "0", "-1.4", "14371", "1,43", "1.4371234", "abc"]) {
      expect(parseRate(bad), bad).toBeNull();
    }
  });

  it("charges each fee in the listing's own currency, with its own limits", () => {
    const config = {
      version: 1,
      percentBp: 200,
      currencyRules: {
        USD: { minMinor: 200, maxMinor: 2500 },
        CAD: { minMinor: 300, maxMinor: 3500 },
      },
    };
    const fee = (currencyCode: string, capacityKg: number, pricePerKgMinor: number) => {
      const q = computeFee({ capacityKg, pricePerKgMinor, currencyCode }, config);
      return q.available ? `${q.currencyCode} ${q.feeMinor} ${q.applied}` : q.reason;
    };
    expect(fee("USD", 20, 4000)).toBe("USD 1600 percent");
    expect(fee("CAD", 20, 4000)).toBe("CAD 1600 percent");
    expect(fee("USD", 5, 1000)).toBe("USD 200 minimum");
    expect(fee("CAD", 5, 1000)).toBe("CAD 300 minimum");
    expect(fee("USD", 30, 10_000)).toBe("USD 2500 maximum");
    expect(fee("CAD", 30, 10_000)).toBe("CAD 3500 maximum");
    expect(fee("GBP", 5, 1000)).toBe("currency_not_supported");
    expect(toPaypalAmount(1650, "CAD")).toBe("16.50");
  });

  it("never shows a bare dollar sign", () => {
    expect(formatMoney(123_450, "USD", 2)).toBe("US$1,234.50");
    expect(formatMoney(123_450, "CAD", 2)).toBe("CA$1,234.50");
  });
});

describe("admin settings", () => {
  let conn: DbConnection;
  beforeAll(async () => {
    conn = createDb({ pgliteDataDir: "memory://" });
    await conn.migrate();
    await conn.db.insert(user).values({ id: "ada", name: "Ada", email: admin.email });
  });
  afterAll(() => conn.close());
  beforeEach(async () => {
    await conn.db.delete(platformSetting);
    await conn.db.delete(auditLog);
  });

  it("stays free with no end date until an admin changes it", async () => {
    expect(await getLaunchTrial(conn.db)).toEqual(LAUNCH_TRIAL);
    expect(await getActiveTrial(conn.db, at("2026-12-13T12:00:00Z"))).toEqual({ endsAt: null });
    expect(await getActiveTrial(conn.db, at("2026-12-25T00:00:00Z"))).toEqual({ endsAt: null });
    expect(await getActiveTrial(conn.db, at("2028-01-01T00:00:00Z"))).toEqual({ endsAt: null });

    // A setting saved before end dates became optional still reads correctly.
    await conn.db
      .insert(platformSetting)
      .values({ key: "launch_trial", value: { ...LAUNCH_TRIAL, endDate: "2026-12-25" } });
    expect(await getActiveTrial(conn.db, at("2026-12-25T00:00:00Z"))).toBeNull();
    await conn.db.delete(platformSetting);

    const next = { ...LAUNCH_TRIAL, endDate: "2026-12-27", note: "Extended by two days" };
    expect(await updateLaunchTrial(conn.db, moderator, next)).toMatchObject({ ok: false });
    expect(await updateLaunchTrial(conn.db, admin, { ...next, note: "" })).toMatchObject({
      fieldErrors: { note: expect.any(String) },
    });
    expect(
      await updateLaunchTrial(conn.db, admin, { ...next, endDate: "2026-12-01" }),
    ).toMatchObject({ fieldErrors: { endDate: expect.any(String) } });
    expect(await updateLaunchTrial(conn.db, admin, next)).toEqual({ ok: true });
    expect(await getActiveTrial(conn.db, at("2026-12-25T00:00:00Z"))).not.toBeNull();
    expect(await getActiveTrial(conn.db, at("2026-12-27T00:00:00Z"))).toBeNull();
    // Clearing the end date makes it open-ended again.
    expect(
      await updateLaunchTrial(conn.db, admin, { ...next, endDate: null, note: "No end date" }),
    ).toEqual({ ok: true });
    expect(await getActiveTrial(conn.db, at("2027-06-01T00:00:00Z"))).toEqual({ endsAt: null });
    const [entry] = await conn.db.select().from(auditLog);
    expect(entry).toMatchObject({ action: "trial.update", reason: "Extended by two days" });
  });

  it("falls back safely if a saved setting is damaged", async () => {
    await conn.db.insert(platformSetting).values([
      { key: "launch_trial", value: { enabled: "yes" } },
      { key: "exchange_rate", value: { usdToCad: "free" } },
    ]);
    expect(await getLaunchTrial(conn.db)).toEqual(LAUNCH_TRIAL);
    expect(await getExchangeRate(conn.db)).toEqual(DEFAULT_EXCHANGE_RATE);
  });

  it("saves a checked exchange rate", async () => {
    const now = at("2026-12-15T09:00:00Z");
    const input = {
      usdToCad: "1.44",
      source: "Bank of Canada",
      asOf: "2026-12-14",
      note: "Weekly update",
    };
    expect(
      await updateExchangeRate(
        conn.db,
        admin,
        { ...input, usdToCad: "144", asOf: "2026-12-16" },
        now,
      ),
    ).toMatchObject({ fieldErrors: { usdToCad: expect.any(String), asOf: expect.any(String) } });
    expect(await updateExchangeRate(conn.db, admin, input, now)).toEqual({ ok: true });
    expect((await getExchangeRate(conn.db)).usdToCad).toBe("1.44");
  });

  it("keeps fee rules to USD, CAD and GBP", async () => {
    const note = "Set the fees";
    const rule = { minMinor: 200, maxMinor: 2500 };
    expect(
      await updateFeeSettings(conn.db, admin, {
        percentBp: 200,
        currencyRules: { USD: rule, PKR: rule },
        note,
      }),
    ).toMatchObject({ ok: false, formError: expect.stringMatching(/PKR/) });
    const res = await updateFeeSettings(conn.db, admin, {
      percentBp: 200,
      currencyRules: { USD: rule, CAD: rule, GBP: rule },
      note,
    });
    expect(res).toMatchObject({ ok: true });
    const [row] = await conn.db
      .select()
      .from(feeConfiguration)
      .where(eq(feeConfiguration.version, 1));
    expect(Object.keys(row.currencyRules).sort()).toEqual(["CAD", "GBP", "USD"]);
  });

  it("the CAD migration adds one new version of the rules, once, and keeps the old one", async () => {
    const migration = sql.raw(readFileSync("drizzle/0011_cad_fees.sql", "utf8"));
    const versions = () =>
      conn.db.select().from(feeConfiguration).orderBy(asc(feeConfiguration.version));
    await conn.db.delete(feeConfiguration);
    await conn.db.execute(migration);
    expect(await versions()).toEqual([]); // Nothing to extend on a new database.

    const USD = { minMinor: 250, maxMinor: 2500 };
    await conn.db.insert(feeConfiguration).values({
      version: 1,
      percentBp: 150,
      currencyRules: { USD },
      effectiveFrom: new Date(0),
      createdBy: "ada",
    });
    await conn.db.execute(migration);
    await conn.db.execute(migration);
    expect(await versions()).toMatchObject([
      { version: 1, currencyRules: { USD } },
      {
        version: 2,
        percentBp: 150,
        currencyRules: { USD, CAD: { minMinor: 300, maxMinor: 3500 } },
      },
    ]);
  });

  it("the GBP migration adds one new version of the rules, once, and keeps the old ones", async () => {
    const migration = sql.raw(readFileSync("drizzle/0013_gbp_fees.sql", "utf8"));
    const versions = () =>
      conn.db.select().from(feeConfiguration).orderBy(asc(feeConfiguration.version));
    await conn.db.delete(feeConfiguration);
    await conn.db.execute(migration);
    expect(await versions()).toEqual([]); // Nothing to extend on a new database.

    const USD = { minMinor: 200, maxMinor: 2500 };
    const CAD = { minMinor: 300, maxMinor: 3500 };
    await conn.db.insert(feeConfiguration).values({
      version: 2,
      percentBp: 200,
      currencyRules: { USD, CAD },
      effectiveFrom: new Date(0),
      createdBy: "ada",
    });
    await conn.db.execute(migration);
    await conn.db.execute(migration);
    expect(await versions()).toMatchObject([
      { version: 2, currencyRules: { USD, CAD } },
      {
        version: 3,
        percentBp: 200,
        currencyRules: { USD, CAD, GBP: { minMinor: 200, maxMinor: 2000 } },
      },
    ]);
  });
});
