import { and, count, eq, inArray } from "drizzle-orm";
import type { Database } from "@/db/create-db";
import { listing, savedListing } from "@/db/schema";
import { publicConditions } from "@/server/listings/search";

/** Enough for anyone planning trips; stops a script filling the table. */
export const MAX_SAVED_LISTINGS = 200;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type SaveResult = { ok: true; saved: boolean } | { ok: false; error: string };

/** Which of these listings the member has saved. */
export async function savedListingIds(
  db: Database,
  userId: string,
  listingIds: string[],
): Promise<Set<string>> {
  if (listingIds.length === 0) return new Set();
  const rows = await db
    .select({ id: savedListing.listingId })
    .from(savedListing)
    .where(and(eq(savedListing.userId, userId), inArray(savedListing.listingId, listingIds)));
  return new Set(rows.map((r) => r.id));
}

/**
 * Saves or unsaves a listing. Only live listings can be newly saved;
 * unsaving always works, so a member can tidy up ended trips.
 */
export async function setListingSaved(
  db: Database,
  userId: string,
  listingId: string,
  saved: boolean,
  { now = new Date(), includeDemo }: { now?: Date; includeDemo: boolean },
): Promise<SaveResult> {
  if (!UUID.test(listingId)) return { ok: false, error: "Listing not found." };

  if (!saved) {
    await db
      .delete(savedListing)
      .where(and(eq(savedListing.userId, userId), eq(savedListing.listingId, listingId)));
    return { ok: true, saved: false };
  }

  const [row] = await db
    .select({ publisherId: listing.publisherId })
    .from(listing)
    .where(and(eq(listing.id, listingId), ...publicConditions(now, includeDemo, "any")))
    .limit(1);
  if (!row) return { ok: false, error: "This listing is no longer available." };
  if (row.publisherId === userId) return { ok: false, error: "You can’t save your own listing." };

  const [{ n }] = await db
    .select({ n: count() })
    .from(savedListing)
    .where(eq(savedListing.userId, userId));
  if (n >= MAX_SAVED_LISTINGS) {
    return {
      ok: false,
      error: `You can save up to ${MAX_SAVED_LISTINGS} listings. Remove some to save more.`,
    };
  }

  await db.insert(savedListing).values({ userId, listingId, createdAt: now }).onConflictDoNothing();
  return { ok: true, saved: true };
}
