/**
 * Prepares a fresh, throwaway database for the end-to-end tests:
 * PGLITE_DATA_DIR (./.data/e2e) is wiped, migrated and seeded, and an admin
 * account is created with a random password written to ./.data/e2e-admin.json
 * (git-ignored). Refuses to run against anything but a local e2e folder.
 */
import "./load-env";
import { randomBytes } from "node:crypto";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { execSync } from "node:child_process";
import { and, eq } from "drizzle-orm";
import { DEV_AUTH_SECRET, parseEnv } from "../src/env";
import { createDb } from "../src/db/create-db";
import { city, listing, user } from "../src/db/schema";
import { createAuth } from "../src/server/auth/create-auth";
import { createCipher, deriveDevKey } from "../src/server/listings/crypto";
import { LAUNCH_TRIAL } from "../src/lib/launch-offer";
import { createListing } from "../src/server/listings/service";
import { createParcelRequest } from "../src/server/parcels/service";
import { TRIAL_KEY, writeSetting } from "../src/server/payments/pricing-settings";

/** Test accounts (random passwords), read by the tests. Git-ignored with the rest of .data/. */
export const E2E_ACCOUNTS_FILE = path.resolve(".data/e2e-accounts.json");

const ACCOUNTS = {
  admin: { name: "Erin Admin", email: "e2e-admin@example.test", role: "admin" },
  publisher: { name: "Pat Publisher", email: "e2e-publisher@example.test", role: "user" },
  member: { name: "Mia Member", email: "e2e-member@example.test", role: "user" },
  suspect: { name: "Sam Suspect", email: "e2e-suspect@example.test", role: "user" },
} as const;

const iso = (days: number) => new Date(Date.now() + days * 86_400_000).toISOString().slice(0, 10);

async function main() {
  const env = parseEnv(process.env);
  const dir = path.resolve(env.PGLITE_DATA_DIR);
  if (env.DATABASE_URL || env.APP_ENV === "production" || !/[\\/]\.data[\\/]e2e$/.test(dir)) {
    throw new Error(`Refusing to prepare e2e data in ${dir}. Use PGLITE_DATA_DIR=./.data/e2e.`);
  }
  rmSync(dir, { recursive: true, force: true });
  mkdirSync(path.dirname(dir), { recursive: true });
  execSync("npx tsx scripts/db-migrate.ts", { stdio: "inherit", env: process.env });
  execSync("npx tsx scripts/db-seed.ts", { stdio: "inherit", env: process.env });

  const conn = createDb({ pgliteDataDir: env.PGLITE_DATA_DIR });
  try {
    // Start with the trial off, whatever today's date is, so the payment tests
    // meet the fee. The trial tests switch it on from the admin screen.
    await writeSetting(conn.db, TRIAL_KEY, { ...LAUNCH_TRIAL, enabled: false }, new Date());
    const auth = createAuth({
      db: conn.db,
      baseURL: env.NEXT_PUBLIC_SITE_URL,
      secret: env.BETTER_AUTH_SECRET ?? DEV_AUTH_SECRET,
      sendEmail: async () => {},
      production: false,
    });
    const accounts: Record<string, { email: string; password: string; name: string }> = {};
    const ids: Record<string, string> = {};
    for (const [key, a] of Object.entries(ACCOUNTS)) {
      const password = `${randomBytes(18).toString("base64url")}A9!`;
      await auth.api.signUpEmail({ body: { name: a.name, email: a.email, password } });
      const [u] = await conn.db
        .update(user)
        .set({ role: a.role, emailVerified: true })
        .where(eq(user.email, a.email))
        .returning({ id: user.id });
      accounts[key] = { email: a.email, password, name: a.name };
      ids[key] = u.id;
    }
    writeFileSync(E2E_ACCOUNTS_FILE, JSON.stringify(accounts));

    // Live listings by the publisher, for search, contact and report tests.
    const cityId = async (country: string, name: string) => {
      const [c] = await conn.db
        .select({ id: city.id })
        .from(city)
        .where(and(eq(city.countryCode, country), eq(city.name, name)))
        .orderBy(city.id)
        .limit(1);
      return c.id;
    };
    const cipher = createCipher(deriveDevKey(env.BETTER_AUTH_SECRET ?? DEV_AUTH_SECRET));
    const seeds = [
      {
        from: ["GB", "London"],
        to: ["NG", "Lagos"],
        day: 20,
        kg: 10,
        price: "15",
        messaging: true,
      },
      { from: ["GB", "London"], to: ["NG", "Lagos"], day: 30, kg: 4, price: "9", messaging: false },
      {
        from: ["GB", "Manchester"],
        to: ["GH", "Accra"],
        day: 25,
        kg: 12,
        price: "12",
        messaging: false,
      },
    ];
    for (const l of seeds) {
      const res = await createListing({ db: conn.db, cipher }, ids.publisher, {
        originCountry: l.from[0],
        originCityId: await cityId(l.from[0], l.from[1]),
        destinationCountry: l.to[0],
        destinationCityId: await cityId(l.to[0], l.to[1]),
        departureDate: iso(l.day),
        enquiryDeadline: iso(l.day - 2),
        capacityKg: l.kg,
        pricePerKg: l.price,
        currencyCode: "USD",
        description: "End-to-end test listing.",
        contacts: {
          email: { enabled: true, value: ACCOUNTS.publisher.email, consent: true },
          messaging: { enabled: l.messaging, value: "", consent: l.messaging },
        },
        acceptTerms: true,
      });
      if (!res.ok) throw new Error(`Seed listing failed: ${JSON.stringify(res)}`);
      await conn.db
        .update(listing)
        .set({ status: "published", publishedAt: new Date() })
        .where(eq(listing.id, res.data.id));
    }
    // Live parcel requests by the member, for the parcel request tests.
    const requestSeeds = [
      {
        from: ["GB", "London"],
        to: ["NG", "Lagos"],
        day: 18,
        kg: 3,
        item: "Children’s clothing",
        budget: "40",
        messaging: true,
      },
      {
        from: ["GB", "Manchester"],
        to: ["GH", "Accra"],
        day: 26,
        kg: 6,
        item: "Books for a school",
        budget: "",
        messaging: false,
      },
    ];
    for (const r of requestSeeds) {
      const res = await createParcelRequest({ db: conn.db, cipher }, ids.member, {
        originCountry: r.from[0],
        originCityId: await cityId(r.from[0], r.from[1]),
        destinationCountry: r.to[0],
        destinationCityId: await cityId(r.to[0], r.to[1]),
        itemName: r.item,
        contents: `End-to-end test request: ${r.item.toLowerCase()}, packed open for inspection.`,
        weightKg: r.kg,
        neededByDate: iso(r.day),
        budget: r.budget,
        currencyCode: "GBP",
        contacts: {
          email: { enabled: true, value: ACCOUNTS.member.email, consent: true },
          messaging: { enabled: r.messaging, value: "", consent: r.messaging },
        },
        declareContents: true,
        notProhibited: true,
        allowInspection: true,
        unsealed: true,
        ownership: true,
        acceptTerms: true,
      });
      if (!res.ok || res.data.heldForReview) {
        throw new Error(`Seed parcel request failed: ${JSON.stringify(res)}`);
      }
    }
    console.log("✓ E2E database ready (4 accounts, 3 live listings, 2 parcel requests)");
  } finally {
    await conn.close();
  }
}

main().catch((err) => {
  console.error("✗ E2E preparation failed:", err);
  process.exit(1);
});
