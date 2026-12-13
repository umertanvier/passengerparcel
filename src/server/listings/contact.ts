import { and, countDistinct, eq, gt, ne } from "drizzle-orm";
import { parsePhoneNumberWithError } from "libphonenumber-js/min";
import { contactRevealEvent, listing, listingContact } from "@/db/schema";
import { CONTACT_METHODS, type ContactMethod } from "@/lib/listing-rules";
import { publisherNotSuspended } from "./search";
import type { ListingDeps } from "./service";

/** How many different listings one visitor can reveal (anti-scraping). */
export const REVEAL_LIMITS = { perHour: 10, perDay: 40 } as const;

export type RevealedContact = {
  method: ContactMethod;
  /** What to show, e.g. "+92 300 1234567". */
  display: string;
  /** Link that opens the app: tel: or mailto:. */
  href: string;
};

export type RevealResult =
  | { ok: true; contacts: RevealedContact[] }
  | { ok: false; error: string; reason: "unavailable" | "rate_limited" | "sample" };

function toContact(
  method: ContactMethod,
  value: string,
  routeLabel: string,
): RevealedContact | null {
  if (method === "email") {
    const subject = encodeURIComponent(`Your PassengerParcel listing: ${routeLabel}`);
    return { method, display: value, href: `mailto:${value}?subject=${subject}` };
  }
  if (method === "phone") {
    let display = value;
    try {
      display = parsePhoneNumberWithError(value).formatInternational();
    } catch {
      // keep the stored E.164 value
    }
    return { method, display, href: `tel:+${value.replace(/\D/g, "")}` };
  }
  return null; // website messaging has its own box on the listing page
}

/**
 * Returns the contact details a publisher chose to show, for a live listing
 * only. A hidden phone number isn't among them: it's stored on the listing,
 * not in listing_contact. Each reveal is recorded (anonymously) and limited per visitor.
 */
export async function revealContacts(
  deps: ListingDeps,
  args: { listingId: string; viewerHash: string; routeLabel: string },
  now = new Date(),
): Promise<RevealResult> {
  const { db, cipher } = deps;
  const [row] = await db
    .select({ status: listing.status, expiresAt: listing.expiresAt, isDemo: listing.isDemo })
    .from(listing)
    .where(and(eq(listing.id, args.listingId), publisherNotSuspended(now)));
  if (!row || row.status !== "published" || row.expiresAt <= now) {
    return { ok: false, reason: "unavailable", error: "This listing isn’t taking enquiries." };
  }
  if (row.isDemo) {
    return {
      ok: false,
      reason: "sample",
      error: "This is a sample listing, so it has no real contact details.",
    };
  }

  // Revealing the same listing again doesn't count towards the limit.
  const alreadyRevealed = await db
    .select({ id: contactRevealEvent.id })
    .from(contactRevealEvent)
    .where(
      and(
        eq(contactRevealEvent.viewerHash, args.viewerHash),
        eq(contactRevealEvent.listingId, args.listingId),
        gt(contactRevealEvent.createdAt, new Date(now.getTime() - 24 * 3600_000)),
      ),
    )
    .limit(1);

  if (alreadyRevealed.length === 0) {
    const distinctSince = async (ms: number) => {
      const [{ n }] = await db
        .select({ n: countDistinct(contactRevealEvent.listingId) })
        .from(contactRevealEvent)
        .where(
          and(
            eq(contactRevealEvent.viewerHash, args.viewerHash),
            ne(contactRevealEvent.listingId, args.listingId),
            gt(contactRevealEvent.createdAt, new Date(now.getTime() - ms)),
          ),
        );
      return n;
    };
    if (
      (await distinctSince(3600_000)) >= REVEAL_LIMITS.perHour ||
      (await distinctSince(24 * 3600_000)) >= REVEAL_LIMITS.perDay
    ) {
      return {
        ok: false,
        reason: "rate_limited",
        error:
          "You’ve viewed contact details for a lot of listings recently. Please try again later.",
      };
    }
  }

  await db
    .insert(contactRevealEvent)
    .values({ listingId: args.listingId, viewerHash: args.viewerHash, createdAt: now });

  const rows = await db
    .select({
      method: listingContact.method,
      value: listingContact.valueEncrypted,
    })
    .from(listingContact)
    .where(eq(listingContact.listingId, args.listingId));

  const contacts = CONTACT_METHODS.map((method) => {
    const value = rows.find((r) => r.method === method)?.value;
    return value ? toContact(method, cipher.decrypt(value), args.routeLabel) : null;
  }).filter((c): c is RevealedContact => c !== null);

  return { ok: true, contacts };
}
