/**
 * Travel Help rules shared by the public pages, the admin editor and the server.
 * Pure functions only (no database), so they're easy to test.
 */

export const EMERGENCY_SERVICES = [
  "police",
  "ambulance",
  "fire",
  "coastguard",
  "medical_advice",
  "tourist_help",
  "other",
] as const;
export type EmergencyService = (typeof EMERGENCY_SERVICES)[number];

export const SERVICE_LABELS: Record<EmergencyService, string> = {
  police: "Police",
  ambulance: "Ambulance",
  fire: "Fire",
  coastguard: "Coastguard",
  medical_advice: "Medical advice (non-emergency)",
  tourist_help: "Tourist help",
  other: "Other",
};

/** Services that mean "call this in a life-threatening emergency". */
export const URGENT_SERVICES: readonly EmergencyService[] = [
  "police",
  "ambulance",
  "fire",
  "coastguard",
];

export const LINK_CATEGORIES = [
  "travel_advice",
  "entry_requirements",
  "customs",
  "embassy",
  "airport",
  "airline",
  "health",
  "other",
] as const;
export type LinkCategory = (typeof LINK_CATEGORIES)[number];

export const LINK_CATEGORY_LABELS: Record<LinkCategory, string> = {
  travel_advice: "Travel advice",
  entry_requirements: "Entry requirements and visas",
  customs: "Customs",
  embassy: "Embassies and consular help",
  airport: "Airports",
  airline: "Airlines",
  health: "Health",
  other: "Other official sources",
};

/** PLAN.md decision 10: entries not checked for this long are flagged. */
export const REVIEW_INTERVAL_DAYS = 180;
const DAY = 24 * 60 * 60 * 1000;

export function isStale(lastReviewedAt: Date | null, now = new Date()) {
  return !lastReviewedAt || now.getTime() - lastReviewedAt.getTime() > REVIEW_INTERVAL_DAYS * DAY;
}

/** "+44 20 7946 0000" → "+442079460000" for a tel: link. */
export function telHref(number: string) {
  return `tel:${number.replace(/[^\d+*#]/g, "")}`;
}

/** Digits, spaces, dashes and an optional leading +; 2–15 digits. */
export function validatePhoneNumber(raw: string): string | null {
  const v = raw.trim();
  if (!/^\+?[\d\s-]+$/.test(v)) return "Use digits only (spaces, dashes and a leading + are fine).";
  const digits = v.replace(/\D/g, "").length;
  if (digits < 2 || digits > 15) return "A phone number has 2 to 15 digits.";
  return null;
}

/** Normalises spacing: "  1 800  463 " → "1 800 463". */
export function cleanPhoneNumber(raw: string) {
  return raw.trim().replace(/\s+/g, " ");
}

/** Official sources must be https links. */
export function validateHttpsUrl(raw: string): string | null {
  try {
    const u = new URL(raw.trim());
    if (u.protocol !== "https:") return "Use an https:// link.";
    if (!u.hostname.includes(".")) return "That doesn't look like a website address.";
    return null;
  } catch {
    return "Enter a full link, starting with https://";
  }
}

export function validateSlug(raw: string): string | null {
  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(raw)) return "Use lowercase letters, numbers and dashes.";
  if (raw.length > 60) return "Keep it under 60 characters.";
  if (raw === "countries") return "That address is reserved.";
  return null;
}

export function slugify(title: string) {
  return title
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60)
    .replace(/-+$/, "");
}

/** Lists the services of a number in reading order: "Ambulance, fire and police". */
export function describeServices(services: readonly EmergencyService[]) {
  const names = EMERGENCY_SERVICES.filter((s) => services.includes(s)).map((s, i) =>
    i === 0 ? SERVICE_LABELS[s] : SERVICE_LABELS[s].toLowerCase(),
  );
  if (names.length <= 1) return names[0] ?? "";
  return `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`;
}

/** One number for police, ambulance and fire together. */
export function isUnified(services: readonly EmergencyService[]) {
  return (["police", "ambulance", "fire"] as const).every((s) => services.includes(s));
}
