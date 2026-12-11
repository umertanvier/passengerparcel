/**
 * Seeds reference data: countries, currencies and cities. Safe to run
 * repeatedly: it never changes admin decisions (enabled countries/currencies).
 *
 * In development only, it also enables a small sample of countries so you can
 * create listings locally. That is NOT a compliance decision, and it never
 * runs when APP_ENV=production.
 */
import "./load-env";
import { count, sql } from "drizzle-orm";
import { parseEnv } from "../src/env";
import { createDb } from "../src/db/create-db";
import { city, country, currency, feeConfiguration, riskRule } from "../src/db/schema";
import { createFeeConfigVersion } from "../src/server/payments/fee-config";
import { buildCities, buildCountries, buildCurrencies } from "../src/server/reference/datasets";
import { seedStarterHelpContent } from "../src/server/help/service";

/**
 * First fee rules (PLAN.md decisions 2, 2a, 2b): 2% of the listing value,
 * minimum USD 2, maximum USD 25. Only created if no fee rules exist yet.
 * Production starts with USD only: add other currencies with `npm run fees`
 * once you've checked your payment provider supports them.
 */
const DEFAULT_PERCENT_BP = 200;
const PRODUCTION_RULES = { USD: { minMinor: 200, maxMinor: 2500 } };
/**
 * DEVELOPMENT SAMPLE ONLY: rough local-currency equivalents so listings in the
 * dev sample countries can be paid for with the test checkout. Not real
 * pricing decisions, and never used when APP_ENV=production.
 */
const DEV_SAMPLE_RULES = {
  USD: { minMinor: 200, maxMinor: 2500 },
  GBP: { minMinor: 200, maxMinor: 2000 },
  EUR: { minMinor: 200, maxMinor: 2300 },
  CAD: { minMinor: 300, maxMinor: 3500 },
  AED: { minMinor: 800, maxMinor: 9000 },
  NGN: { minMinor: 300_000, maxMinor: 4_000_000 },
  PKR: { minMinor: 60_000, maxMinor: 700_000 },
  INR: { minMinor: 17_000, maxMinor: 210_000 },
  KES: { minMinor: 26_000, maxMinor: 320_000 },
  GHS: { minMinor: 3_000, maxMinor: 38_000 },
  BDT: { minMinor: 24_000, maxMinor: 300_000 },
};

const DEV_SAMPLE_COUNTRIES = [
  "GB",
  "US",
  "NG",
  "PK",
  "IN",
  "AE",
  "CA",
  "DE",
  "FR",
  "KE",
  "GH",
  "BD",
];

/**
 * Starter rules: listings that match go to a person for review before they're
 * published. They're a starting point, not legal advice.
 */
const STARTER_RISK_RULES: ["keyword" | "new_account", string, string][] = [
  ["keyword", "cash", "carrying money for others"],
  ["keyword", "gold", "valuables and customs declarations"],
  ["keyword", "jewellery", "valuables and customs declarations"],
  ["keyword", "medicine", "prescription drugs need paperwork"],
  ["keyword", "tablets", "prescription drugs need paperwork"],
  ["keyword", "vape", "restricted on many airlines"],
  ["keyword", "battery", "lithium batteries are restricted in checked bags"],
  ["keyword", "weapon", "prohibited item"],
  ["keyword", "no questions asked", "suggests the contents are hidden"],
  ["keyword", "sealed package", "traveller can't check the contents"],
  ["keyword", "western union", "common in payment scams"],
  ["keyword", "gift card", "common in payment scams"],
  ["new_account", "3:20", "account under 3 days old offering 20 kg or more"],
];

async function main() {
  const env = parseEnv(process.env);
  const conn = createDb(
    env.DATABASE_URL ? { databaseUrl: env.DATABASE_URL } : { pgliteDataDir: env.PGLITE_DATA_DIR },
  );
  const { db } = conn;
  try {
    const countries = buildCountries();
    await db
      .insert(country)
      .values(countries)
      .onConflictDoUpdate({ target: country.code, set: { name: sql`excluded.name` } });

    const currencies = buildCurrencies();
    await db
      .insert(currency)
      .values(currencies)
      .onConflictDoUpdate({
        target: currency.code,
        set: { name: sql`excluded.name`, minorUnits: sql`excluded.minor_units` },
      });

    const [{ value: existingCities }] = await db.select({ value: count() }).from(city);
    let cityCount = existingCities;
    if (existingCities === 0) {
      const cities = buildCities(new Set(countries.map((c) => c.code)));
      for (let i = 0; i < cities.length; i += 1000) {
        await db
          .insert(city)
          .values(cities.slice(i, i + 1000))
          .onConflictDoNothing();
      }
      cityCount = cities.length;
    }

    if (env.APP_ENV === "development") {
      await db
        .update(country)
        .set({
          listingsEnabled: true,
          reviewedAt: new Date(),
          reviewedBy: "dev-seed",
          reviewNote: "DEVELOPMENT SAMPLE ONLY. Not a compliance decision.",
        })
        .where(sql`${country.code} in ${DEV_SAMPLE_COUNTRIES} and ${country.reviewedBy} is null`);
    }

    const [{ value: feeVersions }] = await db.select({ value: count() }).from(feeConfiguration);
    let feeNote = "";
    if (feeVersions === 0) {
      const dev = env.APP_ENV !== "production";
      await createFeeConfigVersion(db, {
        percentBp: DEFAULT_PERCENT_BP,
        currencyRules: dev ? DEV_SAMPLE_RULES : PRODUCTION_RULES,
        createdBy: "seed",
        note: dev
          ? "DEVELOPMENT SAMPLE ONLY. Local-currency limits are rough equivalents, not pricing decisions."
          : "Initial rules: 2%, min USD 2, max USD 25 (PLAN.md decisions 2, 2a, 2b).",
        effectiveFrom: new Date(0),
      });
      feeNote = ", fee rules v1";
    }

    // Starter risk rules (PLAN.md decision 9). Only added to an empty table, so
    // anything an admin changes later is kept. Review them in Admin → Settings.
    const [{ value: ruleCount }] = await db.select({ value: count() }).from(riskRule);
    if (ruleCount === 0) {
      await db.insert(riskRule).values(
        STARTER_RISK_RULES.map(([kind, value, note]) => ({
          kind,
          value,
          note: `Starter rule: ${note}. Review before launch.`,
        })),
      );
      feeNote += `, ${STARTER_RISK_RULES.length} starter risk rules`;
    }

    const help = await seedStarterHelpContent(db);
    if (help.numbers || help.links || help.articles) {
      feeNote += `, Travel Help (${help.articles} articles; ${help.numbers} numbers and ${help.links} links as drafts to review)`;
    }

    console.log(
      `✓ Seeded ${countries.length} countries, ${currencies.length} currencies, ${cityCount} cities${feeNote}` +
        (env.APP_ENV === "development"
          ? ` (dev: sample countries enabled: ${DEV_SAMPLE_COUNTRIES.join(", ")})`
          : ""),
    );
  } finally {
    await conn.close();
  }
}

main().catch((err) => {
  console.error("✗ Seed failed:", err);
  process.exit(1);
});
