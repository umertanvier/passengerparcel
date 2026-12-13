/**
 * The launch trial: for a few days, listings are published without a fee.
 * Pure functions only. The dates live in platform settings (Admin → Settings),
 * and fall back to LAUNCH_TRIAL until an admin changes them.
 *
 * A trial runs from the start of `startDate` to the start of `endDate`, both
 * in `timeZone`. So `endDate` is the first day fees apply: 13 to 18 December
 * is five whole days, 13, 14, 15, 16 and 17 December.
 */
export type LaunchTrial = {
  enabled: boolean;
  /** YYYY-MM-DD: the first free day. */
  startDate: string;
  /** YYYY-MM-DD: the day the trial expires, at 00:00. */
  endDate: string;
  timeZone: string;
};

export const LAUNCH_TRIAL: LaunchTrial = {
  enabled: true,
  startDate: "2026-12-13",
  endDate: "2026-12-18",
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
    endsAt: startOfDay(trial.endDate, trial.timeZone),
  };
}

export type TrialPhase = "off" | "upcoming" | "active" | "ended";

export function trialPhase(trial: LaunchTrial, now: Date): TrialPhase {
  if (!trial.enabled) return "off";
  const { startsAt, endsAt } = trialWindow(trial);
  if (now < startsAt) return "upcoming";
  return now < endsAt ? "active" : "ended";
}

export function trialDays(trial: Pick<LaunchTrial, "startDate" | "endDate">) {
  return Math.round((Date.parse(trial.endDate) - Date.parse(trial.startDate)) / DAY);
}

/** Checks dates before they're saved. Returns a problem for each field, or an empty object. */
export function validateTrial(t: LaunchTrial): Record<string, string> {
  const problems: Record<string, string> = {};
  if (!isRealDate(t.startDate)) problems.startDate = "Enter a date.";
  if (!isRealDate(t.endDate)) problems.endDate = "Enter a date.";
  if (!TRIAL_TIME_ZONES.some((z) => z.id === t.timeZone)) problems.timeZone = "Choose a time zone.";
  if (!Object.keys(problems).length) {
    const days = trialDays(t);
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

/** "18 December 2026 at 00:00 UTC" */
export function trialEndLabel(trial: LaunchTrial) {
  return `${formatTrialDate(trial.endDate)} at 00:00 ${zoneLabel(trial.timeZone)}`;
}

/** "17 December 2026" */
export function trialLastDayLabel(trial: LaunchTrial) {
  const before = new Date(Date.parse(`${trial.endDate}T00:00:00Z`) - DAY);
  return formatTrialDate(before.toISOString().slice(0, 10));
}
