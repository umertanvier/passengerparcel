import { getDb } from "@/db";
import type { SaveState } from "@/components/listings/save-listing-button";
import { getCurrentUser } from "@/server/auth";
import { savedListingIds } from "@/server/listings/saved";

/**
 * The star on each card: saved or not for a signed-in member, a sign-in link
 * otherwise. Members don't get a star on their own listings.
 */
export async function getSaveStates(
  listings: { id: string; publisherId: string }[],
  /** Where to come back to after signing in. */
  returnTo: string,
): Promise<(id: string) => SaveState | undefined> {
  const viewer = await getCurrentUser();
  if (!viewer) {
    const signInHref = `/sign-in?next=${encodeURIComponent(returnTo)}`;
    return () => ({ signedIn: false, signInHref });
  }
  const saved = await savedListingIds(
    getDb(),
    viewer.id,
    listings.filter((l) => l.publisherId !== viewer.id).map((l) => l.id),
  );
  const own = new Set(listings.filter((l) => l.publisherId === viewer.id).map((l) => l.id));
  return (id) => (own.has(id) ? undefined : { signedIn: true, saved: saved.has(id) });
}
