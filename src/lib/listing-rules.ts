/**
 * Listing rules shared by the browser and the server. Pure functions only,
 * so they're easy to test. Limits are deliberately conservative; they move to
 * admin-editable settings in M7.
 */
export const LISTING_LIMITS = {
  minCapacityKg: 0.5,
  maxCapacityKg: 100,
  maxPricePerKg: 100_000, // in major units of the chosen currency
  maxAirlineLength: 80,
  maxDescriptionLength: 1000,
  maxRouteNotesLength: 500,
  /** Max listings a user can have that haven't ended (anti-spam). */
  maxOpenListingsPerUser: 20,
  /** How far ahead a departure can be. */
  maxDaysAhead: 365,
} as const;

/** Bump when the listing rules/terms text the publisher confirms changes. */
export const LISTING_TERMS_VERSION = "listing-terms-2026-12-13";
/** Bump when the contact-display consent wording changes. */
export const CONTACT_CONSENT_VERSION = "contact-consent-2026-12-v1";

export const CONTACT_METHODS = ["whatsapp", "email", "phone", "messaging"] as const;
export type ContactMethod = (typeof CONTACT_METHODS)[number];

/** Methods a publisher can choose today (website messaging arrived in M9). */
export const AVAILABLE_CONTACT_METHODS: readonly ContactMethod[] = CONTACT_METHODS;

/** Methods whose number must be verified by SMS code first (PLAN.md decision 5). */
export const PHONE_CONTACT_METHODS = ["whatsapp", "phone"] as const;

export const CONTACT_METHOD_LABELS: Record<ContactMethod, string> = {
  whatsapp: "WhatsApp",
  email: "Email",
  phone: "Phone call",
  messaging: "Website messaging",
};

// ---------------------------------------------------------------------------
// Dates. Listings use calendar dates (YYYY-MM-DD) in the traveller's local time.
// ---------------------------------------------------------------------------

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

export function isIsoDate(value: string): boolean {
  if (!ISO_DATE.test(value)) return false;
  const d = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === value;
}

export function addDays(isoDate: string, days: number): string {
  const d = new Date(`${isoDate}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/**
 * The earliest calendar date that is still "today" somewhere on Earth
 * (UTC-12). Using this, a traveller in any time zone can list a same-day
 * departure without the server wrongly rejecting it.
 */
export function earliestAllowedDate(now: Date): string {
  return new Date(now.getTime() - 12 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

/**
 * A listing expires once its departure date has ended in every time zone:
 * 12:00 UTC on the following day (= midnight at UTC-12).
 */
export function computeExpiresAt(departureDate: string): Date {
  return new Date(`${addDays(departureDate, 1)}T12:00:00Z`);
}

// ---------------------------------------------------------------------------
// Money: stored as integer minor units (cents) to avoid floating-point errors.
// ---------------------------------------------------------------------------

/** "12.50" with 2 decimals → 1250. Returns null if invalid or too precise. */
export function toMinorUnits(value: string, minorUnits: number): number | null {
  const trimmed = value.trim();
  const pattern = minorUnits > 0 ? new RegExp(`^\\d+(\\.\\d{1,${minorUnits}})?$`) : /^\d+$/;
  if (!pattern.test(trimmed)) return null;
  const [whole, fraction = ""] = trimmed.split(".");
  const result = Number(whole) * 10 ** minorUnits + Number(fraction.padEnd(minorUnits, "0") || 0);
  return Number.isSafeInteger(result) ? result : null;
}

export function fromMinorUnits(amount: number, minorUnits: number): string {
  return (amount / 10 ** minorUnits).toFixed(minorUnits);
}

export function formatMoney(amountMinor: number, currencyCode: string, minorUnits: number) {
  // "US$12.00" and "CA$12.00": a bare "$" would be unclear with both in use.
  return new Intl.NumberFormat("en-GB", {
    style: "currency",
    currency: currencyCode,
    minimumFractionDigits: minorUnits,
    maximumFractionDigits: minorUnits,
  }).format(amountMinor / 10 ** minorUnits);
}

// ---------------------------------------------------------------------------
// Status machine (spec §4.2)
// ---------------------------------------------------------------------------

export type ListingStatus =
  | "draft"
  | "pending_payment"
  | "pending_moderation"
  | "published"
  | "paused"
  | "expired"
  | "removed_by_publisher"
  | "removed_by_admin"
  | "payment_failed";

export type StatusActor = "publisher" | "admin" | "system";

/** Allowed transitions, per actor. Anything not listed is rejected. */
const TRANSITIONS: Record<StatusActor, Partial<Record<ListingStatus, ListingStatus[]>>> = {
  publisher: {
    draft: ["pending_payment", "removed_by_publisher"],
    pending_payment: ["draft", "removed_by_publisher"],
    payment_failed: ["pending_payment", "removed_by_publisher"],
    pending_moderation: ["removed_by_publisher"],
    published: ["paused", "removed_by_publisher"],
    paused: ["published", "removed_by_publisher"],
    expired: ["removed_by_publisher"],
  },
  admin: {
    pending_moderation: ["published", "removed_by_admin"],
    // "pending_moderation" = hold for review: hidden, and the publisher can't undo it.
    published: ["paused", "removed_by_admin", "pending_moderation"],
    paused: ["published", "removed_by_admin", "pending_moderation"],
    removed_by_admin: ["published", "paused"],
    draft: ["removed_by_admin"],
    pending_payment: ["removed_by_admin"],
    payment_failed: ["removed_by_admin"],
    expired: ["removed_by_admin"],
  },
  system: {
    // Payment results (M5) and the expiry job.
    pending_payment: ["published", "pending_moderation", "payment_failed"],
    payment_failed: ["published", "pending_moderation"],
    // Several independent reports hold a live listing for review (M7).
    published: ["expired", "pending_moderation"],
    paused: ["expired"],
    pending_moderation: ["expired"],
  },
};

export function canTransition(from: ListingStatus, to: ListingStatus, actor: StatusActor) {
  return TRANSITIONS[actor][from]?.includes(to) ?? false;
}

/** Listings that have ended and no longer count towards limits. */
export const ENDED_STATUSES: readonly ListingStatus[] = [
  "expired",
  "removed_by_publisher",
  "removed_by_admin",
];

/** Core fields (route, date, capacity, price) can only change before payment. */
export const FULLY_EDITABLE_STATUSES: readonly ListingStatus[] = [
  "draft",
  "pending_payment",
  "payment_failed",
];

/** Statuses whose details can still be edited at all. */
export const EDITABLE_STATUSES: readonly ListingStatus[] = [
  ...FULLY_EDITABLE_STATUSES,
  "pending_moderation",
  "published",
  "paused",
];

export const STATUS_LABELS: Record<ListingStatus, string> = {
  draft: "Draft",
  pending_payment: "Awaiting payment",
  pending_moderation: "In review",
  published: "Live",
  paused: "Paused",
  expired: "Expired",
  removed_by_publisher: "Removed",
  removed_by_admin: "Removed by PassengerParcel",
  payment_failed: "Payment failed",
};

/** URL-safe slug, e.g. "london-to-lagos-2027-01-15-k3f9". */
export function makeSlug(origin: string, destination: string, date: string, suffix: string) {
  const part = (s: string) =>
    s
      .normalize("NFKD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 40) || "city";
  return `${part(origin)}-to-${part(destination)}-${date}-${suffix}`;
}
