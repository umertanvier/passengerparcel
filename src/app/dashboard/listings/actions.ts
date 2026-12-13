"use server";

import { getDb } from "@/db";
import { getCurrentUser } from "@/server/auth";
import { getListingDeps } from "@/server/listings";
import {
  changeListingStatus,
  createListing,
  updateListing,
  type ActionResult,
} from "@/server/listings/service";

const signedOut = {
  ok: false,
  formError:
    "You’ve been signed out. Sign in again in another tab, then come back here and press the button again. What you typed is still here.",
} as const;

export async function createListingAction(input: unknown): Promise<ActionResult<{ id: string }>> {
  const user = await getCurrentUser();
  if (!user) return signedOut;
  if (!user.emailVerified) return { ok: false, formError: "Please confirm your email first." };
  return createListing(getListingDeps(), user.id, input);
}

export async function updateListingAction(id: string, input: unknown): Promise<ActionResult> {
  const user = await getCurrentUser();
  if (!user) return signedOut;
  return updateListing(getListingDeps(), user.id, String(id), input);
}

const PUBLISHER_TARGETS = ["paused", "published", "removed_by_publisher"] as const;
type PublisherTarget = (typeof PUBLISHER_TARGETS)[number];

/** Pause, resume or remove one of your own listings. */
export async function setListingStatusAction(
  id: string,
  to: PublisherTarget,
): Promise<ActionResult> {
  const user = await getCurrentUser();
  if (!user) return signedOut;
  if (!PUBLISHER_TARGETS.includes(to)) return { ok: false, formError: "Unknown action." };
  return changeListingStatus(getDb(), {
    listingId: String(id),
    to,
    actor: "publisher",
    actorId: user.id,
    ownerId: user.id,
  });
}
