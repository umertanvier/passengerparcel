/**
 * Sample listings for development and demos. They are marked is_demo, shown
 * with a "Sample listing" badge, kept out of search engines and the sitemap,
 * and never shown when APP_ENV=production. This command refuses to run there.
 *
 *   npm run seed:demo            replace all sample listings
 *   npm run seed:demo -- --remove   delete them
 *
 * Stop `npm run dev` first when using the local PGlite database.
 */
import "./load-env";
import "./refuse-production";
import { randomBytes } from "node:crypto";
import { and, desc, eq, sql } from "drizzle-orm";
import { DEV_AUTH_SECRET, parseEnv } from "../src/env";
import { createDb } from "../src/db/create-db";
import { city, country, listing, listingContact, listingEvent, user } from "../src/db/schema";
import {
  CONTACT_CONSENT_VERSION,
  LISTING_TERMS_VERSION,
  addDays,
  computeExpiresAt,
  makeSlug,
} from "../src/lib/listing-rules";
import { createCipher, deriveDevKey } from "../src/server/listings/crypto";
import { PARCEL_DECLARATION_VERSION } from "../src/lib/validation/parcel-request";

const DEMO_USER_ID = "demo-sample-publisher";

/** Sample parcel requests: [from city, country, to city, country, days ahead, kg, item, contents, budget?, currency] */
const REQUEST_SAMPLES: [
  string,
  string,
  string,
  string,
  number,
  number,
  string,
  string,
  string | null,
  string,
][] = [
  [
    "London",
    "GB",
    "Lagos",
    "NG",
    14,
    3,
    "Children’s clothing",
    "Six children’s T-shirts, two pairs of jeans and a winter jacket, all new with tags.",
    "40",
    "GBP",
  ],
  [
    "Toronto",
    "CA",
    "Karachi",
    "PK",
    20,
    1.5,
    "Wedding cards",
    "About 120 printed wedding invitation cards with envelopes, unsealed in a clear box.",
    null,
    "CAD",
  ],
  [
    "Manchester",
    "GB",
    "Accra",
    "GH",
    25,
    5,
    "Books for a school",
    "Twelve paperback children’s books and two dictionaries for a primary school library.",
    "30",
    "GBP",
  ],
  [
    "Houston",
    "US",
    "Lagos",
    "NG",
    30,
    2,
    "Phone accessories",
    "Two phone chargers, three cables and a power bank under 100 Wh, in original packaging that can be opened.",
    "35",
    "USD",
  ],
];

/** [from city, country, to city, country, days ahead, kg, price, currency, airline?] */
const SAMPLES: [string, string, string, string, number, number, string, string, string?][] = [
  ["Karachi", "PK", "London", "GB", 6, 8, "12.50", "USD", "Sample Airways"],
  ["Lahore", "PK", "Manchester", "GB", 12, 15, "10", "USD"],
  ["London", "GB", "Lagos", "NG", 9, 20, "9", "USD", "Sample Airways"],
  ["Lagos", "NG", "Houston", "US", 15, 10, "14", "USD"],
  ["Dubai", "AE", "Mumbai", "IN", 4, 5, "40", "USD"],
  ["Toronto", "CA", "Dhaka", "BD", 21, 23, "11", "CAD"],
  ["Nairobi", "KE", "Frankfurt am Main", "DE", 18, 12, "13", "CAD"],
  ["Accra", "GH", "Paris", "FR", 27, 7, "15", "CAD", "Sample Airways"],
  ["New York City", "US", "Accra", "GH", 33, 18, "8.50", "USD"],
];

async function main() {
  const env = parseEnv(process.env);
  const remove = process.argv.includes("--remove");
  const conn = createDb(
    env.DATABASE_URL ? { databaseUrl: env.DATABASE_URL } : { pgliteDataDir: env.PGLITE_DATA_DIR },
  );
  const { db } = conn;
  const cipher = createCipher(
    env.CONTACT_ENCRYPTION_KEY
      ? Buffer.from(env.CONTACT_ENCRYPTION_KEY, "base64")
      : deriveDevKey(env.BETTER_AUTH_SECRET ?? DEV_AUTH_SECRET),
  );

  try {
    await db.delete(listing).where(eq(listing.isDemo, true));
    if (remove) {
      await db.delete(user).where(eq(user.id, DEMO_USER_ID));
      console.log("✓ Removed all sample listings");
      return;
    }

    // A publisher account that can't sign in (no password, unverified, reserved domain).
    await db
      .insert(user)
      .values({
        id: DEMO_USER_ID,
        name: "Sample Traveller",
        email: "samples@passengerparcel.invalid",
        emailVerified: false,
      })
      .onConflictDoNothing();

    const today = new Date().toISOString().slice(0, 10);
    let created = 0;
    const skipped: string[] = [];

    for (const [fromName, fromCc, toName, toCc, days, kg, price, cur, airline] of SAMPLES) {
      const find = async (name: string, cc: string) => {
        const [row] = await db
          .select({ id: city.id, name: city.name, enabled: country.listingsEnabled })
          .from(city)
          .innerJoin(country, eq(country.code, city.countryCode))
          .where(
            and(eq(city.countryCode, cc), sql`lower(${city.asciiName}) = ${name.toLowerCase()}`),
          )
          .orderBy(desc(city.population))
          .limit(1);
        return row;
      };
      const [from, to] = [await find(fromName, fromCc), await find(toName, toCc)];
      if (!from || !to) {
        skipped.push(`${fromName} → ${toName} (city not found)`);
        continue;
      }
      if (!from.enabled || !to.enabled) {
        skipped.push(`${fromName} → ${toName} (country not open for listings)`);
        continue;
      }

      const departureDate = addDays(today, days);
      const minor = Math.round(Number(price) * 100);
      const [row] = await db
        .insert(listing)
        .values({
          slug: makeSlug(
            from.name,
            to.name,
            departureDate,
            `sample-${randomBytes(2).toString("hex")}`,
          ),
          publisherId: DEMO_USER_ID,
          originCountry: fromCc,
          originCityId: from.id,
          destinationCountry: toCc,
          destinationCityId: to.id,
          departureDate,
          enquiryDeadline: addDays(departureDate, -2),
          capacityKg: kg,
          pricePerKgMinor: minor,
          currencyCode: cur,
          airlineName: airline ?? null,
          description:
            "SAMPLE LISTING for testing PassengerParcel. This is not a real trip and nobody will answer enquiries.",
          status: "published",
          termsAcceptedAt: new Date(),
          termsVersion: LISTING_TERMS_VERSION,
          publishedAt: new Date(Date.now() - created * 3 * 3600_000),
          expiresAt: computeExpiresAt(departureDate),
          isDemo: true,
        })
        .returning({ id: listing.id });
      await db.insert(listingContact).values({
        listingId: row.id,
        method: "email",
        valueEncrypted: cipher.encrypt("sample@example.com"),
        consentedAt: new Date(),
        consentVersion: CONTACT_CONSENT_VERSION,
      });
      await db.insert(listingEvent).values({
        listingId: row.id,
        actorType: "system",
        toStatus: "published",
        reason: "sample data (seed:demo)",
      });
      created++;
    }

    // Parcel requests, also marked as samples.
    let requests = 0;
    for (const [
      fromName,
      fromCc,
      toName,
      toCc,
      days,
      kg,
      item,
      contents,
      budget,
      cur,
    ] of REQUEST_SAMPLES) {
      const pick = async (name: string, cc: string) => {
        const [row] = await db
          .select({ id: city.id, name: city.name, enabled: country.listingsEnabled })
          .from(city)
          .innerJoin(country, eq(country.code, city.countryCode))
          .where(
            and(eq(city.countryCode, cc), sql`lower(${city.asciiName}) = ${name.toLowerCase()}`),
          )
          .orderBy(desc(city.population))
          .limit(1);
        return row;
      };
      const [from, to] = [await pick(fromName, fromCc), await pick(toName, toCc)];
      if (!from || !to || !from.enabled || !to.enabled) {
        skipped.push(`request ${fromName} → ${toName}`);
        continue;
      }
      const neededByDate = addDays(today, days);
      const [row] = await db
        .insert(listing)
        .values({
          kind: "request",
          slug: `parcel-${makeSlug(from.name, to.name, neededByDate, `sample-${randomBytes(2).toString("hex")}`)}`,
          publisherId: DEMO_USER_ID,
          originCountry: fromCc,
          originCityId: from.id,
          destinationCountry: toCc,
          destinationCityId: to.id,
          itemName: item,
          description: `SAMPLE REQUEST for testing PassengerParcel. ${contents}`,
          capacityKg: kg,
          neededByDate,
          budgetMinor: budget === null ? null : Math.round(Number(budget) * 100),
          currencyCode: cur,
          contentsDeclaredAt: new Date(),
          contentsDeclarationVersion: PARCEL_DECLARATION_VERSION,
          status: "published",
          termsAcceptedAt: new Date(),
          termsVersion: LISTING_TERMS_VERSION,
          publishedAt: new Date(Date.now() - requests * 5 * 3600_000),
          expiresAt: computeExpiresAt(neededByDate),
          isDemo: true,
        })
        .returning({ id: listing.id });
      await db.insert(listingContact).values({
        listingId: row.id,
        method: "messaging",
        valueEncrypted: null,
        consentedAt: new Date(),
        consentVersion: CONTACT_CONSENT_VERSION,
      });
      await db.insert(listingEvent).values({
        listingId: row.id,
        actorType: "system",
        toStatus: "published",
        reason: "sample data (seed:demo)",
      });
      requests++;
    }

    console.log(`✓ Created ${created} sample listings and ${requests} sample parcel requests.`);
    if (skipped.length) console.log(`  Skipped: ${skipped.join("; ")}`);
  } finally {
    await conn.close();
  }
}

main().catch((err) => {
  console.error("✗ Sample data failed:", err);
  process.exit(1);
});
