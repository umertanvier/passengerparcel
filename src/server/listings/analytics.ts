import type { Database } from "@/db/create-db";
import { searchClick, searchEvent } from "@/db/schema";
import type { SearchFilters } from "@/lib/search-params";
import { resolveCountry } from "./search";

/** Records one search (no personal data). Best-effort: never throws. */
export async function logSearchEvent(
  db: Database,
  args: { id: string; filters: SearchFilters; resultCount: number; sessionHash: string },
) {
  try {
    // Page number isn't useful for demand analytics.
    const { from, to, ...rest } = args.filters;
    delete (rest as Partial<SearchFilters>).page;
    const [originCountry, destinationCountry] = await Promise.all([
      resolveCountry(db, from),
      resolveCountry(db, to),
    ]);
    await db.insert(searchEvent).values({
      id: args.id,
      originText: from?.toLowerCase() ?? null,
      destinationText: to?.toLowerCase() ?? null,
      originCountry,
      destinationCountry,
      filters: rest,
      resultCount: args.resultCount,
      sessionHash: args.sessionHash,
    });
  } catch (err) {
    console.error("search event not logged", err);
  }
}

/** Records that a listing was opened from a search. Ignores unknown or repeated clicks. */
export async function logSearchClick(db: Database, searchEventId: string, listingId: string) {
  try {
    await db.insert(searchClick).values({ searchEventId, listingId }).onConflictDoNothing();
  } catch {
    // Unknown search id (e.g. an old or edited link): nothing to record.
  }
}
