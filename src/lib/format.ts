/** Display formatting shared by listing cards, pages and emails. */

/** Calendar dates (YYYY-MM-DD) are shown exactly as entered, with no time-zone shifting. */
export function formatDate(iso: string, style: "short" | "long" = "short") {
  return new Intl.DateTimeFormat("en-GB", {
    weekday: style === "long" ? "long" : "short",
    day: "numeric",
    month: style === "long" ? "long" : "short",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(`${iso}T00:00:00Z`));
}

/** "today", "yesterday", "3 days ago", "2 weeks ago". */
export function timeAgo(date: Date, now = new Date()) {
  const seconds = Math.round((date.getTime() - now.getTime()) / 1000);
  const rtf = new Intl.RelativeTimeFormat("en", { numeric: "auto" });
  const abs = Math.abs(seconds);
  if (abs < 3600) return rtf.format(Math.round(seconds / 60) || 0, "minute");
  if (abs < 86_400) return rtf.format(Math.round(seconds / 3600), "hour");
  if (abs < 7 * 86_400) return rtf.format(Math.round(seconds / 86_400), "day");
  if (abs < 60 * 86_400) return rtf.format(Math.round(seconds / (7 * 86_400)), "week");
  return rtf.format(Math.round(seconds / (30 * 86_400)), "month");
}

export function formatKg(kg: number) {
  return `${Number.isInteger(kg) ? kg : kg.toFixed(1)} kg`;
}

/** "Alice Smith" → "Alice S." so cards don't show full names. */
export function publicName(name: string) {
  const parts = name.trim().split(/\s+/);
  if (parts.length < 2) return parts[0] || "Traveller";
  return `${parts[0]} ${parts[parts.length - 1][0].toUpperCase()}.`;
}
