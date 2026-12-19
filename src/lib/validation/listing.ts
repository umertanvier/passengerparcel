import { z } from "zod";
import { isValidPhoneNumber, parsePhoneNumberWithError } from "libphonenumber-js/min";
import { LISTING_LIMITS as L, addDays, earliestAllowedDate, isIsoDate } from "@/lib/listing-rules";

const optionalText = (max: number, label: string) =>
  z
    .string()
    .trim()
    .max(max, `${label} must be ${max} characters or fewer`)
    .optional()
    .transform((v) => v || undefined);

const isoDate = (label: string) => z.string().refine(isIsoDate, `Choose a valid ${label}`);

export const contactEntry = z.object({
  enabled: z.boolean(),
  value: z.string().trim().max(254).optional().default(""),
  consent: z.boolean(),
});

/** Normalises a phone number to E.164 (+447700900123), or null if invalid. */
export function normalisePhone(value: string): string | null {
  try {
    if (!isValidPhoneNumber(value)) return null;
    return parsePhoneNumberWithError(value).number;
  } catch {
    return null;
  }
}

/**
 * Listing form schema. `now` is injected so date rules are testable and the
 * server decides "today", not the browser.
 */
export function listingSchema(now: Date) {
  const earliest = earliestAllowedDate(now);
  const latest = addDays(earliest, L.maxDaysAhead);

  return z
    .object({
      originCountry: z.string().length(2, "Choose a departure country"),
      originCityId: z.coerce.number().int().positive("Choose a departure city"),
      destinationCountry: z.string().length(2, "Choose a destination country"),
      destinationCityId: z.coerce.number().int().positive("Choose a destination city"),
      departureDate: isoDate("departure date"),
      departureTime: z
        .string()
        .trim()
        .regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Use the format HH:MM")
        .optional()
        .or(z.literal("").transform(() => undefined)),
      arrivalDate: isoDate("arrival date")
        .optional()
        .or(z.literal("").transform(() => undefined)),
      enquiryDeadline: isoDate("enquiry deadline"),
      capacityKg: z.coerce
        .number({ error: "Enter the available capacity" })
        .min(L.minCapacityKg, `Capacity must be at least ${L.minCapacityKg} kg`)
        .max(L.maxCapacityKg, `Capacity can be at most ${L.maxCapacityKg} kg`)
        .refine((v) => Math.round(v * 10) === v * 10, "Use at most one decimal place"),
      pricePerKg: z
        .string()
        .trim()
        .regex(/^\d+(\.\d{1,3})?$/, "Enter a price like 12 or 12.50")
        .refine((v) => Number(v) > 0, "Price must be more than zero")
        .refine((v) => Number(v) <= L.maxPricePerKg, "That price is too high"),
      currencyCode: z.string().length(3, "Choose a currency"),
      airlineName: optionalText(L.maxAirlineLength, "Airline"),
      description: optionalText(L.maxDescriptionLength, "Description"),
      routeNotes: optionalText(L.maxRouteNotesLength, "Route notes"),
      ...contactFields,
      acceptTerms: z.literal(true, {
        error: "Confirm that your listing follows the rules",
      }),
    })
    .superRefine((v, ctx) => {
      const issue = (path: (string | number)[], message: string) =>
        ctx.addIssue({ code: "custom", path, message });

      if (v.originCityId === v.destinationCityId) {
        issue(["destinationCityId"], "Destination must be different from the departure city");
      }
      if (v.departureDate < earliest)
        issue(["departureDate"], "Departure date can’t be in the past");
      if (v.departureDate > latest)
        issue(["departureDate"], `Departure must be within ${L.maxDaysAhead} days`);
      if (v.arrivalDate && v.arrivalDate < v.departureDate)
        issue(["arrivalDate"], "Arrival can’t be before departure");
      if (v.arrivalDate && v.arrivalDate > addDays(v.departureDate, 7))
        issue(["arrivalDate"], "Arrival should be within 7 days of departure");
      if (v.enquiryDeadline > v.departureDate)
        issue(["enquiryDeadline"], "The enquiry deadline can’t be after departure");
      if (v.enquiryDeadline < earliest)
        issue(["enquiryDeadline"], "The enquiry deadline can’t be in the past");

      checkContacts(v, issue);
    });
}

/** Contact choices shared by luggage space listings and parcel requests. */
export const contactFields = {
  contacts: z.object({
    email: contactEntry,
    messaging: contactEntry,
  }),
  /** Optional. Only the owner sees it unless `showPhone` is on. */
  phone: z.string().trim().max(40, "That number is too long").optional().default(""),
  showPhone: z.boolean().optional().default(false),
};

type ContactValues = {
  contacts: Record<"email" | "messaging", z.output<typeof contactEntry>>;
  phone: string;
  showPhone: boolean;
};

/** At least one way to be contacted, each with consent; a valid email and phone. */
export function checkContacts(
  v: ContactValues,
  issue: (path: (string | number)[], message: string) => void,
) {
  const methods = (["email", "messaging"] as const).filter((m) => v.contacts[m].enabled);
  if (methods.length === 0 && !(v.phone && v.showPhone)) {
    issue(
      ["contacts"],
      v.phone
        ? "Choose at least one way for people to contact you. A hidden phone number doesn’t count"
        : "Choose at least one way for people to contact you",
    );
  }
  for (const method of methods) {
    const entry = v.contacts[method];
    if (!entry.consent) {
      issue(["contacts", method, "consent"], "Confirm you agree to show this contact method");
    }
    if (method === "email" && !z.email().safeParse(entry.value).success) {
      issue(["contacts", method, "value"], "Enter a valid email address");
    }
  }
  if (v.phone && !normalisePhone(v.phone)) {
    issue(["phone"], "Enter a valid number with country code, e.g. +44 7911 123456");
  }
}

export type ListingInput = z.input<ReturnType<typeof listingSchema>>;
export type ListingData = z.output<ReturnType<typeof listingSchema>>;
