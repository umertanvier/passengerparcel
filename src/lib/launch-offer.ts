/**
 * Free launch period: until FREE_LISTINGS_UNTIL, listings are published
 * without a fee. Afterwards the normal PayPal listing fee applies, with no
 * code change.
 */

const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;

/**
 * "2026-12-21" means free until the end of that day (UTC). A full ISO
 * timestamp ("2026-12-21T18:00:00Z") is used exactly. Empty or invalid: null.
 */
export function parseFreeUntil(value: string | undefined | null): Date | null {
  if (!value) return null;
  const date = new Date(DATE_ONLY.test(value) ? `${value}T23:59:59.999Z` : value);
  return Number.isNaN(date.getTime()) ? null : date;
}

export function isFreePeriod(until: Date | null, now = new Date()): until is Date {
  return until !== null && now.getTime() < until.getTime();
}

/** e.g. "21 December 2026" */
export function formatFreeUntil(until: Date) {
  return until.toLocaleDateString("en-GB", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
}
