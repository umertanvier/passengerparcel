import { randomBytes } from "node:crypto";
import { aliasedTable, and, asc, count, eq, gte, inArray, notInArray, sql } from "drizzle-orm";
import type { Database } from "@/db/create-db";
import { city, country, currency, listing, listingContact, listingEvent, user } from "@/db/schema";
import { isSupportedCurrency } from "@/lib/currency";
import {
  CONTACT_CONSENT_VERSION,
  EDITABLE_STATUSES,
  ENDED_STATUSES,
  LISTING_TERMS_VERSION,
  computeExpiresAt,
  fromMinorUnits,
  makeSlug,
  toMinorUnits,
  type ContactMethod,
} from "@/lib/listing-rules";
import { normalisePhone } from "@/lib/validation/listing";
import {
  PARCEL_DECLARATION_VERSION,
  PARCEL_LIMITS,
  parcelRequestSchema,
  type ParcelRequestData,
  type ParcelRequestInput,
} from "@/lib/validation/parcel-request";
import { listingRiskFlags, publishOrHold } from "@/server/payments/service";
import {
  isRouteAllowed,
  trimDecimals,
  type ActionResult,
  type ListingDeps,
} from "@/server/listings/service";

/**
 * Parcel requests: someone who needs something carried describes it, and
 * travellers on that route can contact them. They are rows in `listing` with
 * kind "request", so contact privacy, messaging, saving, reports, moderation
 * and expiry work exactly as they do for luggage space. They are always free:
 * no payment step, and the payment code refuses them.
 */

const originCity = aliasedTable(city, "origin_city");
const destinationCity = aliasedTable(city, "destination_city");
const originCountryT = aliasedTable(country, "origin_country_t");
const destinationCountryT = aliasedTable(country, "destination_country_t");

function fail(formError: string, fieldErrors?: Record<string, string>) {
  return { ok: false as const, formError, fieldErrors };
}

function toFieldErrors(issues: { path: PropertyKey[]; message: string }[]) {
  const errors: Record<string, string> = {};
  for (const issue of issues) {
    const key = issue.path.map(String).join(".") || "form";
    errors[key] ??= issue.message;
  }
  return errors;
}

type Prepared = {
  data: ParcelRequestData;
  budgetMinor: number | null;
  originCityName: string;
  destinationCityName: string;
  contacts: { method: ContactMethod; value: string | null }[];
  privatePhone: string | null;
};

/** Validates the form and checks the route, cities and currency against the database. */
async function prepare(
  db: Database,
  raw: unknown,
  now: Date,
): Promise<{ ok: true; value: Prepared } | ReturnType<typeof fail>> {
  const parsed = parcelRequestSchema(now).safeParse(raw);
  if (!parsed.success) {
    return fail("Please fix the highlighted fields.", toFieldErrors(parsed.error.issues));
  }
  const data = parsed.data;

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
    return fail("Requests aren’t available on this route yet.", {
      destinationCountry: "This route isn’t available yet",
    });
  }

  const [cur] = await db
    .select({ minorUnits: currency.minorUnits })
    .from(currency)
    .where(and(eq(currency.code, data.currencyCode), eq(currency.enabled, true)));
  if (!cur || !isSupportedCurrency(data.currencyCode)) {
    return fail("Please fix the highlighted fields.", {
      currencyCode: "Choose US dollars, Canadian dollars or British pounds",
    });
  }
  let budgetMinor: number | null = null;
  if (data.budget) {
    budgetMinor = toMinorUnits(data.budget, cur.minorUnits);
    if (budgetMinor === null || budgetMinor <= 0) {
      return fail("Please fix the highlighted fields.", {
        budget: `Use at most ${cur.minorUnits} decimal places`,
      });
    }
  }

  const contacts: Prepared["contacts"] = [];
  if (data.contacts.email.enabled) {
    contacts.push({ method: "email", value: data.contacts.email.value.toLowerCase() });
  }
  if (data.contacts.messaging.enabled) contacts.push({ method: "messaging", value: null });
  const phone = data.phone ? normalisePhone(data.phone) : null;
  if (phone && data.showPhone) contacts.push({ method: "phone", value: phone });

  return {
    ok: true,
    value: {
      data,
      budgetMinor,
      originCityName: origin.name,
      destinationCityName: destination.name,
      contacts,
      privatePhone: phone && !data.showPhone ? phone : null,
    },
  };
}

/** The request's own columns, as stored. */
function requestColumns(p: Prepared, now: Date, deps: ListingDeps) {
  const { data } = p;
  return {
    originCountry: data.originCountry,
    originCityId: data.originCityId,
    destinationCountry: data.destinationCountry,
    destinationCityId: data.destinationCityId,
    itemName: data.itemName,
    description: data.contents,
    capacityKg: data.weightKg,
    neededByDate: data.neededByDate,
    budgetMinor: p.budgetMinor,
    currencyCode: data.currencyCode,
    routeNotes: data.notes ?? null,
    privatePhoneEncrypted: p.privatePhone && deps.cipher.encrypt(p.privatePhone),
    contentsDeclaredAt: now,
    contentsDeclarationVersion: PARCEL_DECLARATION_VERSION,
    termsAcceptedAt: now,
    termsVersion: LISTING_TERMS_VERSION,
    expiresAt: computeExpiresAt(data.neededByDate),
  };
}

/** How long an identical new request counts as the same save (double click, retry). */
const REPEAT_SAVE_MS = 60_000;

export type ParcelRequestSaved = { id: string; slug: string; heldForReview: boolean };

/**
 * Creates a parcel request and publishes it straight away, free, unless a
 * risk rule holds it for review. There is no payment step.
 */
export async function createParcelRequest(
  deps: ListingDeps,
  userId: string,
  raw: unknown,
  now = new Date(),
): Promise<ActionResult<ParcelRequestSaved>> {
  const { db, cipher } = deps;
  const prepared = await prepare(db, raw, now);
  if (!prepared.ok) return prepared;
  const p = prepared.value;
  const { data } = p;

  return db.transaction(async (tx) => {
    // One save at a time per person, so the checks below can't be raced.
    await tx.select({ id: user.id }).from(user).where(eq(user.id, userId)).for("no key update");

    const [repeat] = await tx
      .select({ id: listing.id, slug: listing.slug, status: listing.status })
      .from(listing)
      .where(
        and(
          eq(listing.publisherId, userId),
          eq(listing.kind, "request"),
          gte(listing.createdAt, new Date(now.getTime() - REPEAT_SAVE_MS)),
          eq(listing.originCityId, data.originCityId),
          eq(listing.destinationCityId, data.destinationCityId),
          eq(listing.neededByDate, data.neededByDate),
          eq(listing.capacityKg, data.weightKg),
          eq(listing.itemName, data.itemName),
          eq(listing.description, data.contents),
        ),
      )
      .limit(1);
    if (repeat) {
      return {
        ok: true as const,
        data: {
          id: repeat.id,
          slug: repeat.slug,
          heldForReview: repeat.status === "pending_moderation",
        },
      };
    }

    const [{ value: open }] = await tx
      .select({ value: count() })
      .from(listing)
      .where(
        and(
          eq(listing.publisherId, userId),
          eq(listing.kind, "request"),
          notInArray(listing.status, [...ENDED_STATUSES]),
        ),
      );
    if (open >= PARCEL_LIMITS.maxOpenRequestsPerUser) {
      return fail(
        `You can have up to ${PARCEL_LIMITS.maxOpenRequestsPerUser} open parcel requests. Remove or wait for older ones to end.`,
      );
    }

    const [row] = await tx
      .insert(listing)
      .values({
        kind: "request",
        slug: `parcel-${makeSlug(
          p.originCityName,
          p.destinationCityName,
          data.neededByDate,
          randomBytes(3).toString("hex"),
        )}`,
        publisherId: userId,
        status: "draft",
        // The request's own clock, so a repeat save is recognised the same way everywhere.
        createdAt: now,
        ...requestColumns(p, now, deps),
      })
      .returning();

    await tx.insert(listingContact).values(
      p.contacts.map((c) => ({
        listingId: row.id,
        method: c.method,
        valueEncrypted: c.value === null ? null : cipher.encrypt(c.value),
        consentedAt: now,
        consentVersion: CONTACT_CONSENT_VERSION,
      })),
    );
    await tx.insert(listingEvent).values({
      listingId: row.id,
      actorId: userId,
      actorType: "publisher",
      fromStatus: null,
      toStatus: "draft",
      reason: "created (parcel request)",
    });
    const flags = await publishOrHold(tx, row, "published (parcel request, free)", now);
    return {
      ok: true as const,
      data: { id: row.id, slug: row.slug, heldForReview: flags.length > 0 },
    };
  });
}

/**
 * Edits a parcel request. Everything can change, since nothing was paid. The
 * sender confirms the declarations again, and a live request whose text or
 * route now matches a risk rule is held for review.
 */
export async function updateParcelRequest(
  deps: ListingDeps,
  userId: string,
  requestId: string,
  raw: unknown,
  now = new Date(),
): Promise<ActionResult<{ heldForReview: boolean }>> {
  const { db, cipher } = deps;
  const [existing] = await db
    .select()
    .from(listing)
    .where(
      and(eq(listing.id, requestId), eq(listing.publisherId, userId), eq(listing.kind, "request")),
    );
  if (!existing) return fail("Parcel request not found.");
  if (!EDITABLE_STATUSES.includes(existing.status)) {
    return fail("This request can no longer be edited.");
  }
  const prepared = await prepare(db, raw, now);
  if (!prepared.ok) return prepared;
  const p = prepared.value;

  return db.transaction(async (tx) => {
    const [row] = await tx
      .update(listing)
      .set(requestColumns(p, now, deps))
      .where(eq(listing.id, requestId))
      .returning();
    await tx.delete(listingContact).where(eq(listingContact.listingId, requestId));
    await tx.insert(listingContact).values(
      p.contacts.map((c) => ({
        listingId: requestId,
        method: c.method,
        valueEncrypted: c.value === null ? null : cipher.encrypt(c.value),
        consentedAt: now,
        consentVersion: CONTACT_CONSENT_VERSION,
      })),
    );

    let heldForReview = existing.status === "pending_moderation";
    if (existing.status === "published") {
      const flags = await listingRiskFlags(tx, row, now);
      if (flags.length) {
        heldForReview = true;
        await tx
          .update(listing)
          .set({ status: "pending_moderation", riskFlags: flags })
          .where(eq(listing.id, requestId));
        await tx.insert(listingEvent).values({
          listingId: requestId,
          actorType: "system",
          fromStatus: "published",
          toStatus: "pending_moderation",
          reason: `edited; held for review: ${flags.join(", ")}`,
        });
      }
    }
    return { ok: true as const, data: { heldForReview } };
  });
}

/** The owner's request as form values, with contact details decrypted. */
export async function getParcelRequestForEdit(
  deps: ListingDeps,
  userId: string,
  requestId: string,
) {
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
    .where(
      and(eq(listing.id, requestId), eq(listing.publisherId, userId), eq(listing.kind, "request")),
    );
  if (!row) return null;
  const l = row.listing;
  const contactRows = await db
    .select()
    .from(listingContact)
    .where(eq(listingContact.listingId, requestId));
  const contact = (m: "email" | "messaging") => {
    const found = contactRows.find((c) => c.method === m);
    return {
      enabled: Boolean(found),
      value: found?.valueEncrypted ? cipher.decrypt(found.valueEncrypted) : "",
      consent: Boolean(found),
    };
  };
  const shownPhone = contactRows.find((c) => c.method === "phone")?.valueEncrypted;
  const phone = shownPhone ?? l.privatePhoneEncrypted;
  // The declarations are confirmed again on every save, so they start unticked.
  const values: Partial<ParcelRequestInput> = {
    originCountry: l.originCountry,
    originCityId: l.originCityId,
    destinationCountry: l.destinationCountry,
    destinationCityId: l.destinationCityId,
    itemName: l.itemName ?? "",
    contents: l.description ?? "",
    weightKg: l.capacityKg,
    neededByDate: l.neededByDate ?? "",
    budget:
      l.budgetMinor === null ? "" : trimDecimals(fromMinorUnits(l.budgetMinor, row.minorUnits)),
    currencyCode: l.currencyCode,
    notes: l.routeNotes ?? "",
    contacts: { email: contact("email"), messaging: contact("messaging") },
    phone: phone ? cipher.decrypt(phone) : "",
    showPhone: Boolean(shownPhone),
  };
  return {
    id: l.id,
    slug: l.slug,
    status: l.status,
    values,
    cities: {
      origin: { id: l.originCityId, name: row.originCityName },
      destination: { id: l.destinationCityId, name: row.destinationCityName },
    },
  };
}

/** The owner's parcel requests, soonest needed first. */
export async function getMyParcelRequests(db: Database, userId: string, now = new Date()) {
  const rows = await db
    .select({
      id: listing.id,
      slug: listing.slug,
      status: listing.status,
      itemName: listing.itemName,
      originCity: originCity.name,
      originCountry: originCountryT.name,
      destinationCity: destinationCity.name,
      destinationCountry: destinationCountryT.name,
      neededByDate: sql<string>`${listing.neededByDate}::text`,
      weightKg: listing.capacityKg,
      budgetMinor: listing.budgetMinor,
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
    .where(and(eq(listing.publisherId, userId), eq(listing.kind, "request")))
    .orderBy(asc(listing.neededByDate));
  return rows.map((r) => ({
    ...r,
    itemName: r.itemName ?? "",
    status:
      r.expiresAt <= now && !ENDED_STATUSES.includes(r.status) ? ("expired" as const) : r.status,
  }));
}

export type MyParcelRequest = Awaited<ReturnType<typeof getMyParcelRequests>>[number];
