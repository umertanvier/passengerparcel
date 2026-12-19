/**
 * What Google Analytics may be told, and nothing else. Pages not listed here
 * (sign-in, dashboard, admin, support tickets, unsubscribe links…) are never
 * reported. Query strings are never read: only the pathname is ever used.
 */
import { legalDocs } from "@/content/legal";

export type PublicPage = { path: string; title: string };
export type PageView = { location: string; title: string; referrer: string };

const PAGES = new Map<string, string>([
  ["/", "Home"],
  ["/explore", "Explore listings"],
  ["/parcels", "Parcel requests"],
  ["/routes", "Routes"],
  ["/how-it-works", "How it works"],
  ["/help", "Travel Help Centre"],
  ["/about", "About"],
  ["/contact", "Contact and support"],
  ["/safety", "Safety guidelines"],
  ["/legal", "Legal Centre"],
  ...legalDocs.map((d) => [`/legal/${d.slug}`, d.title] as const),
  ["/help/airline-and-airport-help", "Airline and airport help"],
  ["/help/carrying-items-for-others", "Carrying items for others"],
  ["/help/entry-customs-and-travel-advice", "Entry, customs and travel advice"],
  ["/help/in-an-emergency", "In an emergency abroad"],
  ["/help/lost-or-delayed-baggage", "Lost or delayed baggage"],
  ["/help/pre-flight-checklist", "Pre-flight checklist"],
  ["/help/travel-document-checklist", "Travel document checklist"],
  ["/help/travel-insurance", "Travel insurance"],
  ["/help/travel-safety", "Travel safety"],
]);

/**
 * The page to report for a pathname, or null when it must not be reported.
 * Addresses that can hold free text are reported under one shared name, so
 * nothing typed into the address bar, and no one's trip, reaches Google.
 */
export function publicPage(pathname: string): PublicPage | null {
  const path = pathname.length > 1 ? pathname.replace(/\/$/, "") : pathname;
  const title = PAGES.get(path);
  if (title) return { path, title };
  if (/^\/listings\/[^/]+$/.test(path)) return { path: "/listings", title: "Listing" };
  if (/^\/parcels\/[^/]+$/.test(path)) return { path: "/parcels/request", title: "Parcel request" };
  if (/^\/routes\/[^/]+$/.test(path)) return { path: "/routes/route", title: "Route" };
  if (/^\/help\/countries\/[a-z]{2}$/.test(path)) return { path, title: "Travel Help: country" };
  if (/^\/help\/[^/]+$/.test(path)) return { path: "/help/article", title: "Travel Help: article" };
  return null;
}

/**
 * Where the visitor came from: the last public page here, or only the name of
 * the website that sent them. Anything else, including our own private pages,
 * becomes our home page.
 */
export function safeReferrer(
  siteOrigin: string,
  previous: PublicPage | null,
  documentReferrer: string,
): string {
  if (previous) return siteOrigin + previous.path;
  try {
    const url = new URL(documentReferrer);
    if (/^https?:$/.test(url.protocol) && url.origin !== siteOrigin) return `${url.origin}/`;
  } catch {
    // Typed address, bookmark or hidden referrer.
  }
  return `${siteOrigin}/`;
}

export type ConsentChoice = "granted" | "denied";

export const CONSENT_KEY = "analytics-consent";
/** How long a choice (and the analytics cookies) lasts before we ask again. */
export const CONSENT_DAYS = 180;

export function encodeConsent(choice: ConsentChoice, now: number): string {
  return JSON.stringify({ choice, at: now });
}

/** The saved choice, or null when there is none, it's damaged or it's too old. */
export function decodeConsent(raw: string | null, now: number): ConsentChoice | null {
  if (!raw) return null;
  try {
    const { choice, at } = JSON.parse(raw) as { choice?: unknown; at?: unknown };
    if (choice !== "granted" && choice !== "denied") return null;
    if (typeof at !== "number" || at > now + 86_400_000) return null;
    return now - at < CONSENT_DAYS * 86_400_000 ? choice : null;
  } catch {
    return null;
  }
}
