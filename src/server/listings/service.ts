import { randomBytes } from "node:crypto";
import {
  aliasedTable,
  and,
  asc,
  count,
  desc,
  eq,
  gte,
  ilike,
  inArray,
  notInArray,
  or,
  sql,
} from "drizzle-orm";
import type { Database } from "@/db/create-db";
import {
  city,
  country,
  currency,
  listing,
  listingContact,
  verifiedPhone,
  listingEvent,
  routeRule,
  user,
} from "@/db/schema";
import {
  AVAILABLE_CONTACT_METHODS,
  CONTACT_CONSENT_VERSION,
  EDITABLE_STATUSES,
  ENDED_STATUSES,
  FULLY_EDITABLE_STATUSES,
  LISTING_LIMITS,
  LISTING_TERMS_VERSION,
  canTransition,
  computeExpiresAt,
  fromMinorUnits,
  makeSlug,
  toMinorUnits,
  type ContactMethod,
  type ListingStatus,
  type StatusActor,
} from "@/lib/listing-rules";
import { isSupportedCurrency, SUPPORTED_CURRENCIES } from "@/lib/currency";
import {
  listingSchema,
  normalisePhone,
  type ListingData,
  type ListingInput,
} from "@/lib/validation/listing";
import { hashPhone } from "@/server/phone/service";
import type { Cipher } from "./crypto";

export type ListingDeps = {
  db: Database;
  cipher: Cipher;
  /**
   * Key for looking up verified phone numbers. When set, WhatsApp and phone
   * numbers must be verified by SMS before they can go on a listing (M9).
   * The app always sets it; some older tests leave it out.
   */
  phoneHashKey?: Buffer;
};

export type ActionResult<T = undefined> =
  | ({ ok: true } & (T extends undefined ? object : { data: T }))
  | { ok: false; formError?: string; fieldErrors?: Record<string, string> };

const fail = (formError: string, fieldErrors?: Record<string, string>) =>
  ({ ok: false, formError, fieldErrors }) as const;

/** Flattens zod issues into { "contacts.email.value": "message" }. */
function toFieldErrors(issues: { path: PropertyKey[]; message: string }[]) {
  const out: Record<string, string> = {};
  for (const i of issues) out[i.path.map(String).join(".") || "form"] ??= i.message;
  return out;
}

// ---------------------------------------------------------------------------
// Reference data
// ---------------------------------------------------------------------------

export async function getEnabledCountries(db: Database) {
  return db
    .select({ code: country.code, name: country.name })
    .from(country)
    .where(eq(country.listingsEnabled, true))
    .orderBy(asc(country.name));
}

export async function getEnabledCurrencies(db: Database) {
  return db
    .select({ code: currency.code, name: currency.name, minorUnits: currency.minorUnits })
    .from(currency)
    .where(and(eq(currency.enabled, true), inArray(currency.code, [...SUPPORTED_CURRENCIES])))
    .orderBy(desc(currency.code)); // USD first
}

/** City autocomplete within one country: prefix matches first, then by population. */
export async function searchCities(db: Database, countryCode: string, query: string, limit = 8) {
  const q = query.trim().normalize("NFKD").replace(/[̀-ͯ]/g, "").slice(0, 60);
  const base = db.select({ id: city.id, name: city.name, population: city.population }).from(city);
  if (!q) {
    return base
      .where(eq(city.countryCode, countryCode))
      .orderBy(desc(city.population))
      .limit(limit);
  }
  const escaped = q.replace(/[\\%_]/g, (c) => `\\${c}`);
  return base
    .where(
      and(
        eq(city.countryCode, countryCode),
        or(ilike(city.asciiName, `%${escaped}%`), ilike(city.name, `%${escaped}%`)),
      ),
    )
    .orderBy(
      sql`case when lower(${city.asciiName}) like lower(${`${escaped}%`}) then 0 else 1 end`,
      desc(city.population),
    )
    .limit(limit);
}

/**
 * Route availability (spec §12.2): an explicit route rule wins; otherwise
 * both countries must be enabled.
 */
export async function isRouteAllowed(db: Database, origin: string, destination: string) {
  const [rule] = await db
    .select({ status: routeRule.status })
    .from(routeRule)
    .where(and(eq(routeRule.originCountry, origin), eq(routeRule.destinationCountry, destination)));
  if (rule) return rule.status === "enabled";
  const enabled = await db
    .select({ code: country.code })
    .from(country)
    .where(and(inArray(country.code, [origin, destination]), eq(country.listingsEnabled, true)));
  const codes = new Set(enabled.map((c) => c.code));
  return codes.has(origin) && codes.has(destination);
}

// ---------------------------------------------------------------------------
// Validation against the database
// ---------------------------------------------------------------------------

type Prepared = {
  data: ListingData;
  pricePerKgMinor: number;
  originCityName: string;
  destinationCityName: string;
  contacts: { method: ContactMethod; value: string | null; verifiedAt: Date | null }[];
};

async function prepare(
  deps: ListingDeps,
  userId: string,
  raw: unknown,
  now: Date,
  /** The currency of a listing whose price can no longer change. */
  lockedCurrency?: string,
): Promise<{ ok: true; value: Prepared } | ReturnType<typeof fail>> {
  const parsed = listingSchema(now).safeParse(raw);
  if (!parsed.success) {
    return fail("Please fix the highlighted fields.", toFieldErrors(parsed.error.issues));
  }
  const data = parsed.data;
  const { db } = deps;

  const cities = await db
    .select({ id: city.id, name: city.name, countryCode: city.countryCode })
    .from(city)
    .where(inArray(city.id, [data.originCityId, data.destinationCityId]));
  const origin = cities.find((c) => c.id === data.originCityId);
  const destination = cities.find((c) => c.id === data.destinationCityId);
  if (!origin || origin.countryCode !== data.originCountry) {
    return fail("Please fix the highlighted fields.", {
      originCityId: "Choose a city from the list",
    });
  }
  if (!destination || destination.countryCode !== data.destinationCountry) {
    return fail("Please fix the highlighted fields.", {
      destinationCityId: "Choose a city from the list",
    });
  }

  if (!(await isRouteAllowed(db, data.originCountry, data.destinationCountry))) {
    return fail("Listings aren’t available on this route yet.", {
      destinationCountry: "This route isn’t available yet",
    });
  }

  const [cur] = await db
    .select({ minorUnits: currency.minorUnits })
    .from(currency)
    .where(and(eq(currency.code, data.currencyCode), eq(currency.enabled, true)));
  if (!cur || (!isSupportedCurrency(data.currencyCode) && data.currencyCode !== lockedCurrency)) {
    return fail("Please fix the highlighted fields.", {
      currencyCode: "Choose US dollars or Canadian dollars",
    });
  }
  const pricePerKgMinor = toMinorUnits(data.pricePerKg, cur.minorUnits);
  if (pricePerKgMinor === null || pricePerKgMinor <= 0) {
    return fail("Please fix the highlighted fields.", {
      pricePerKg:
        cur.minorUnits === 0
          ? `${data.currencyCode} doesn’t use decimals`
          : `Use at most ${cur.minorUnits} decimal places`,
    });
  }

  const contacts: Prepared["contacts"] = [];
  const unverified: Record<string, string> = {};
  for (const method of AVAILABLE_CONTACT_METHODS) {
    if (!data.contacts[method].enabled) continue;
    const raw = data.contacts[method].value;
    if (method === "messaging") {
      contacts.push({ method, value: null, verifiedAt: null });
    } else if (method === "email") {
      contacts.push({ method, value: raw.toLowerCase(), verifiedAt: null });
    } else {
      const value = normalisePhone(raw)!;
      let verifiedAt: Date | null = null;
      if (deps.phoneHashKey) {
        const [row] = await db
          .select({ verifiedAt: verifiedPhone.verifiedAt })
          .from(verifiedPhone)
          .where(
            and(
              eq(verifiedPhone.userId, userId),
              eq(verifiedPhone.phoneHash, hashPhone(deps.phoneHashKey, value)),
            ),
          );
        if (!row)
          unverified[`contacts.${method}.value`] = "Verify this number with a text code first";
        verifiedAt = row?.verifiedAt ?? null;
      }
      contacts.push({ method, value, verifiedAt });
    }
  }
  if (Object.keys(unverified).length) {
    return fail("Verify your phone number before saving.", unverified);
  }

  return {
    ok: true,
    value: {
      data,
      pricePerKgMinor,
      originCityName: origin.name,
      destinationCityName: destination.name,
      contacts,
    },
  };
}

function coreFieldsOf(row: {
  originCityId: number;
  destinationCityId: number;
  departureDate: string;
  capacityKg: number;
  pricePerKgMinor: number;
  currencyCode: string;
}) {
  return [
    row.originCityId,
    row.destinationCityId,
    row.departureDate,
    row.capacityKg,
    row.pricePerKgMinor,
    row.currencyCode,
  ].join("|");
}

// ---------------------------------------------------------------------------
// Create / update
// ---------------------------------------------------------------------------

/** How long an identical new listing counts as the same save. */
const REPEAT_SAVE_MS = 60_000;

export async function createListing(
  deps: ListingDeps,
  userId: string,
  raw: unknown,
  now = new Date(),
): Promise<ActionResult<{ id: string }>> {
  const { db, cipher } = deps;

  const prepared = await prepare(deps, userId, raw, now);
  if (!prepared.ok) return prepared;
  const { data, pricePerKgMinor, originCityName, destinationCityName, contacts } = prepared.value;

  return db.transaction(async (tx) => {
    // One save at a time per person, so the checks below can't be raced.
    await tx.select({ id: user.id }).from(user).where(eq(user.id, userId)).for("no key update");

    // The same trip saved again moments later is a double click or a retry
    // after a lost connection: return the listing that was already created.
    const [repeat] = await tx
      .select({ id: listing.id })
      .from(listing)
      .where(
        and(
          eq(listing.publisherId, userId),
          eq(listing.status, "pending_payment"),
          gte(listing.createdAt, new Date(now.getTime() - REPEAT_SAVE_MS)),
          eq(listing.originCityId, data.originCityId),
          eq(listing.destinationCityId, data.destinationCityId),
          eq(listing.departureDate, data.departureDate),
          eq(listing.enquiryDeadline, data.enquiryDeadline),
          eq(listing.capacityKg, data.capacityKg),
          eq(listing.pricePerKgMinor, pricePerKgMinor),
          eq(listing.currencyCode, data.currencyCode),
          sql`${listing.airlineName} is not distinct from ${data.airlineName ?? null}`,
          sql`${listing.description} is not distinct from ${data.description ?? null}`,
        ),
      )
      .limit(1);
    if (repeat) return { ok: true as const, data: { id: repeat.id } };

    const [{ value: open }] = await tx
      .select({ value: count() })
      .from(listing)
      .where(and(eq(listing.publisherId, userId), notInArray(listing.status, [...ENDED_STATUSES])));
    if (open >= LISTING_LIMITS.maxOpenListingsPerUser) {
      return fail(
        `You can have up to ${LISTING_LIMITS.maxOpenListingsPerUser} open listings. Remove or wait for older ones to end.`,
      );
    }

    const [row] = await tx
      .insert(listing)
      .values({
        slug: makeSlug(
          originCityName,
          destinationCityName,
          data.departureDate,
          randomBytes(3).toString("hex"),
        ),
        publisherId: userId,
        originCountry: data.originCountry,
        originCityId: data.originCityId,
        destinationCountry: data.destinationCountry,
        destinationCityId: data.destinationCityId,
        departureDate: data.departureDate,
        departureTime: data.departureTime ?? null,
        arrivalDate: data.arrivalDate ?? null,
        enquiryDeadline: data.enquiryDeadline,
        capacityKg: data.capacityKg,
        pricePerKgMinor,
        currencyCode: data.currencyCode,
        airlineName: data.airlineName ?? null,
        description: data.description ?? null,
        routeNotes: data.routeNotes ?? null,
        status: "pending_payment",
        termsAcceptedAt: now,
        termsVersion: LISTING_TERMS_VERSION,
        expiresAt: computeExpiresAt(data.departureDate),
      })
      .returning({ id: listing.id });

    await tx.insert(listingContact).values(
      contacts.map((c) => ({
        listingId: row.id,
        method: c.method,
        valueEncrypted: c.value === null ? null : cipher.encrypt(c.value),
        verifiedAt: c.verifiedAt,
        consentedAt: now,
        consentVersion: CONTACT_CONSENT_VERSION,
      })),
    );
    await tx.insert(listingEvent).values({
      listingId: row.id,
      actorId: userId,
      actorType: "publisher",
      fromStatus: null,
      toStatus: "pending_payment",
      reason: "created",
    });
    return { ok: true as const, data: { id: row.id } };
  });
}

export async function updateListing(
  deps: ListingDeps,
  userId: string,
  listingId: string,
  raw: unknown,
  now = new Date(),
): Promise<ActionResult> {
  const { db, cipher } = deps;
  const [existing] = await db
    .select()
    .from(listing)
    .where(and(eq(listing.id, listingId), eq(listing.publisherId, userId)));
  if (!existing) return fail("Listing not found.");
  if (!EDITABLE_STATUSES.includes(existing.status)) {
    return fail("This listing can no longer be edited.");
  }

  const fullyEditable = FULLY_EDITABLE_STATUSES.includes(existing.status);
  // A published listing keeps its price, so it keeps its currency too, even one
  // that new listings can no longer use.
  const prepared = await prepare(
    deps,
    userId,
    raw,
    now,
    fullyEditable ? undefined : existing.currencyCode,
  );
  if (!prepared.ok) return prepared;
  const { data, pricePerKgMinor, contacts } = prepared.value;

  if (
    !fullyEditable &&
    coreFieldsOf(existing) !==
      coreFieldsOf({ ...data, pricePerKgMinor, capacityKg: data.capacityKg })
  ) {
    return fail(
      "Route, departure date, capacity, price and currency can’t be changed after a listing is paid for. Create a new listing instead.",
    );
  }

  // Keep the original consent time for methods that were already consented to.
  const previous = await db
    .select({ method: listingContact.method, consentedAt: listingContact.consentedAt })
    .from(listingContact)
    .where(eq(listingContact.listingId, listingId));
  const consentedAt = new Map(previous.map((p) => [p.method, p.consentedAt]));

  await db.transaction(async (tx) => {
    await tx
      .update(listing)
      .set({
        originCountry: data.originCountry,
        originCityId: data.originCityId,
        destinationCountry: data.destinationCountry,
        destinationCityId: data.destinationCityId,
        departureDate: data.departureDate,
        departureTime: data.departureTime ?? null,
        arrivalDate: data.arrivalDate ?? null,
        enquiryDeadline: data.enquiryDeadline,
        capacityKg: data.capacityKg,
        pricePerKgMinor,
        currencyCode: data.currencyCode,
        airlineName: data.airlineName ?? null,
        description: data.description ?? null,
        routeNotes: data.routeNotes ?? null,
        termsAcceptedAt: now,
        termsVersion: LISTING_TERMS_VERSION,
        expiresAt: computeExpiresAt(data.departureDate),
      })
      .where(eq(listing.id, listingId));
    await tx.delete(listingContact).where(eq(listingContact.listingId, listingId));
    await tx.insert(listingContact).values(
      contacts.map((c) => ({
        listingId,
        method: c.method,
        valueEncrypted: c.value === null ? null : cipher.encrypt(c.value),
        verifiedAt: c.verifiedAt,
        consentedAt: consentedAt.get(c.method) ?? now,
        consentVersion: CONTACT_CONSENT_VERSION,
      })),
    );
  });
  return { ok: true };
}

// ---------------------------------------------------------------------------
// Status changes
// ---------------------------------------------------------------------------

export async function changeListingStatus(
  db: Database,
  args: {
    listingId: string;
    to: ListingStatus;
    actor: StatusActor;
    actorId: string | null;
    /** Required for publisher actions: the listing must belong to this user. */
    ownerId?: string;
    reason?: string;
  },
  now = new Date(),
): Promise<ActionResult> {
  const conditions = [eq(listing.id, args.listingId)];
  if (args.ownerId) conditions.push(eq(listing.publisherId, args.ownerId));
  const [existing] = await db
    .select()
    .from(listing)
    .where(and(...conditions));
  if (!existing) return fail("Listing not found.");

  if (!canTransition(existing.status, args.to, args.actor)) {
    return fail("That change isn’t allowed for this listing.");
  }
  if (args.to === "published" && existing.expiresAt <= now) {
    return fail("This listing’s departure date has passed.");
  }

  await db.transaction(async (tx) => {
    await tx
      .update(listing)
      .set({
        status: args.to,
        ...(args.to === "published" && !existing.publishedAt ? { publishedAt: now } : {}),
      })
      .where(eq(listing.id, args.listingId));
    await tx.insert(listingEvent).values({
      listingId: args.listingId,
      actorId: args.actorId,
      actorType: args.actor,
      fromStatus: existing.status,
      toStatus: args.to,
      reason: args.reason ?? null,
    });
  });
  return { ok: true };
}

/** "12.50" → "12.5", "12.00" → "12", "1200" → "1200" (only trims after a decimal point). */
export function trimDecimals(value: string) {
  return value.includes(".") ? value.replace(/0+$/, "").replace(/\.$/, "") : value;
}

// ---------------------------------------------------------------------------
// Reads
// ---------------------------------------------------------------------------

const originCity = aliasedTable(city, "origin_city");
const destinationCity = aliasedTable(city, "destination_city");
const originCountryT = aliasedTable(country, "origin_country_t");
const destinationCountryT = aliasedTable(country, "destination_country_t");

export async function getMyListings(db: Database, userId: string, now = new Date()) {
  const rows = await db
    .select({
      id: listing.id,
      slug: listing.slug,
      status: listing.status,
      originCity: originCity.name,
      originCountry: originCountryT.name,
      destinationCity: destinationCity.name,
      destinationCountry: destinationCountryT.name,
      departureDate: listing.departureDate,
      enquiryDeadline: listing.enquiryDeadline,
      capacityKg: listing.capacityKg,
      pricePerKgMinor: listing.pricePerKgMinor,
      currencyCode: listing.currencyCode,
      minorUnits: currency.minorUnits,
      expiresAt: listing.expiresAt,
      createdAt: listing.createdAt,
    })
    .from(listing)
    .innerJoin(originCity, eq(originCity.id, listing.originCityId))
    .innerJoin(destinationCity, eq(destinationCity.id, listing.destinationCityId))
    .innerJoin(originCountryT, eq(originCountryT.code, listing.originCountry))
    .innerJoin(destinationCountryT, eq(destinationCountryT.code, listing.destinationCountry))
    .innerJoin(currency, eq(currency.code, listing.currencyCode))
    .where(eq(listing.publisherId, userId))
    .orderBy(asc(listing.departureDate));

  // The expiry job (M5) flips statuses; until it runs, show the true state.
  return rows.map((r) => ({
    ...r,
    status:
      r.expiresAt <= now && !ENDED_STATUSES.includes(r.status) ? ("expired" as const) : r.status,
  }));
}

export type MyListing = Awaited<ReturnType<typeof getMyListings>>[number];

/** The owner's listing as form values, with contact details decrypted. */
export async function getListingForEdit(deps: ListingDeps, userId: string, listingId: string) {
  const { db, cipher } = deps;
  const [row] = await db
    .select({
      listing,
      minorUnits: currency.minorUnits,
      originCityName: originCity.name,
      destinationCityName: destinationCity.name,
    })
    .from(listing)
    .innerJoin(currency, eq(currency.code, listing.currencyCode))
    .innerJoin(originCity, eq(originCity.id, listing.originCityId))
    .innerJoin(destinationCity, eq(destinationCity.id, listing.destinationCityId))
    .where(and(eq(listing.id, listingId), eq(listing.publisherId, userId)));
  if (!row) return null;

  const contactRows = await db
    .select()
    .from(listingContact)
    .where(eq(listingContact.listingId, listingId));
  const contacts = Object.fromEntries(
    (["whatsapp", "email", "phone", "messaging"] as const).map((m) => {
      const found = contactRows.find((c) => c.method === m);
      return [
        m,
        {
          enabled: Boolean(found),
          value: found?.valueEncrypted ? cipher.decrypt(found.valueEncrypted) : "",
          consent: Boolean(found),
        },
      ];
    }),
  ) as ListingInput["contacts"];

  const l = row.listing;
  const values: ListingInput = {
    originCountry: l.originCountry,
    originCityId: l.originCityId,
    destinationCountry: l.destinationCountry,
    destinationCityId: l.destinationCityId,
    departureDate: l.departureDate,
    departureTime: l.departureTime ?? "",
    arrivalDate: l.arrivalDate ?? "",
    enquiryDeadline: l.enquiryDeadline,
    capacityKg: l.capacityKg,
    pricePerKg: trimDecimals(fromMinorUnits(l.pricePerKgMinor, row.minorUnits)),
    currencyCode: l.currencyCode,
    airlineName: l.airlineName ?? "",
    description: l.description ?? "",
    routeNotes: l.routeNotes ?? "",
    contacts,
    acceptTerms: false as unknown as true,
  };
  return {
    status: l.status,
    minorUnits: row.minorUnits,
    values,
    cityNames: { origin: row.originCityName, destination: row.destinationCityName },
  };
}
