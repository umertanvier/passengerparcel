/**
 * The launch offer: while it runs, listings are published without a fee.
 * Pure functions only. The settings live in platform settings (Admin → Settings),
 * and fall back to LAUNCH_TRIAL until an admin changes them.
 *
 * It runs from the start of `startDate`, in `timeZone`. With no `endDate` it
 * runs until an admin changes it, and the site never shows an end date. With
 * an `endDate`, it ends at the start of that day: 13 to 25 December is twelve
 * whole days, 13 to 24 December.
 */
export type LaunchTrial = {
  enabled: boolean;
  /** YYYY-MM-DD: the first free day. */
  startDate: string;
  /** YYYY-MM-DD: the day the trial expires, at 00:00. Null: no end date. */
  endDate: string | null;
  timeZone: string;
};

export const LAUNCH_TRIAL: LaunchTrial = {
  enabled: true,
  startDate: "2026-12-13",
  // Free until the owner decides to introduce fees (decided 19 December 2026).
  endDate: null,
  timeZone: "UTC",
};

export const TRIAL_TIME_ZONES = [
  { id: "UTC", label: "UTC" },
  { id: "America/Toronto", label: "Eastern Time (Toronto, New York)" },
  { id: "America/Vancouver", label: "Pacific Time (Vancouver, Los Angeles)" },
  { id: "Europe/London", label: "UK time (London)" },
  { id: "Asia/Karachi", label: "Pakistan time (Karachi)" },
  { id: "Asia/Kolkata", label: "India time (Delhi)" },
] as const;

const DAY = 86_400_000;
const DATE = /^\d{4}-\d{2}-\d{2}$/;

function isRealDate(date: string) {
  if (!DATE.test(date)) return false;
  const d = new Date(`${date}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().startsWith(date);
}

/** How far `timeZone` is ahead of UTC at that moment, in milliseconds. */
function zoneOffset(at: number, timeZone: string) {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-US", {
      timeZone,
      hourCycle: "h23",
      year: "numeric",
      month: "numeric",
      day: "numeric",
      hour: "numeric",
      minute: "numeric",
      second: "numeric",
    })
      .formatToParts(at)
      .map((p) => [p.type, Number(p.value)]),
  );
  const local = Date.UTC(
    parts.year,
    parts.month - 1,
    parts.day,
    parts.hour,
    parts.minute,
    parts.second,
  );
  return local - Math.floor(at / 1000) * 1000;
}

/** The moment a calendar day begins in a time zone. */
export function startOfDay(date: string, timeZone: string): Date {
  const utc = Date.parse(`${date}T00:00:00Z`);
  const first = utc - zoneOffset(utc, timeZone);
  // Once more, in case the clocks change between those two moments.
  return new Date(utc - zoneOffset(first, timeZone));
}

export function trialWindow(trial: LaunchTrial) {
  return {
    startsAt: startOfDay(trial.startDate, trial.timeZone),
    /** Null: the offer has no end date. */
    endsAt: trial.endDate ? startOfDay(trial.endDate, trial.timeZone) : null,
  };
}

export type TrialPhase = "off" | "upcoming" | "active" | "ended";

export function trialPhase(trial: LaunchTrial, now: Date): TrialPhase {
  if (!trial.enabled) return "off";
  const { startsAt, endsAt } = trialWindow(trial);
  if (now < startsAt) return "upcoming";
  return !endsAt || now < endsAt ? "active" : "ended";
}

/** Whole free days, or null when the offer has no end date. */
export function trialDays(trial: Pick<LaunchTrial, "startDate" | "endDate">) {
  if (!trial.endDate) return null;
  return Math.round((Date.parse(trial.endDate) - Date.parse(trial.startDate)) / DAY);
}

/** Checks dates before they're saved. Returns a problem for each field, or an empty object. */
export function validateTrial(t: LaunchTrial): Record<string, string> {
  const problems: Record<string, string> = {};
  if (!isRealDate(t.startDate)) problems.startDate = "Enter a date.";
  if (t.endDate !== null && !isRealDate(t.endDate))
    problems.endDate = "Enter a date, or leave it empty.";
  if (!TRIAL_TIME_ZONES.some((z) => z.id === t.timeZone)) problems.timeZone = "Choose a time zone.";
  if (!Object.keys(problems).length) {
    const days = trialDays(t);
    if (days === null) return problems;
    if (days < 1) problems.endDate = "The trial must end after it starts.";
    else if (days > 366) problems.endDate = "Keep the trial to a year or less.";
  }
  return problems;
}

/** "18 December 2026" */
export function formatTrialDate(date: string) {
  return new Date(`${date}T00:00:00Z`).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
}

export function zoneLabel(timeZone: string) {
  return TRIAL_TIME_ZONES.find((z) => z.id === timeZone)?.label ?? timeZone;
}

/** "18 December 2026 at 00:00 UTC", or null with no end date. For staff pages only. */
export function trialEndLabel(trial: LaunchTrial) {
  if (!trial.endDate) return null;
  return `${formatTrialDate(trial.endDate)} at 00:00 ${zoneLabel(trial.timeZone)}`;
}

/** "17 December 2026", or null with no end date. For staff pages only. */
export function trialLastDayLabel(trial: LaunchTrial) {
  if (!trial.endDate) return null;
  const before = new Date(Date.parse(`${trial.endDate}T00:00:00Z`) - DAY);
  return formatTrialDate(before.toISOString().slice(0, 10));
}

/** What the public site says while the offer runs. Never a date. */
export const LAUNCH_OFFER_HEADLINE = "Free during our launch period";
export const LAUNCH_OFFER_TEXT =
  "Free during our launch period. We’re making it easier for travellers and senders to discover PassengerParcel and get started.";
