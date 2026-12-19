"use server";

import { after } from "next/server";
import { and, eq } from "drizzle-orm";
import { getDb } from "@/db";
import { listing } from "@/db/schema";
import { getAlertDeps } from "@/server/alerts";
import { alertForNewListing } from "@/server/alerts/service";
import { getCurrentUser } from "@/server/auth";
import { getListingDeps } from "@/server/listings";
import { changeListingStatus, type ActionResult } from "@/server/listings/service";
import {
  createParcelRequest,
  updateParcelRequest,
  type ParcelRequestSaved,
} from "@/server/parcels/service";

const signedOut = {
  ok: false,
  formError:
    "You’ve been signed out. Sign in again in another tab, then come back here and press the button again. What you typed is still here.",
} as const;

/** Post a parcel request. Free: it goes live straight away unless held for review. */
export async function createParcelRequestAction(
  input: unknown,
): Promise<ActionResult<ParcelRequestSaved>> {
  const user = await getCurrentUser();
  if (!user) return signedOut;
  if (!user.emailVerified) return { ok: false, formError: "Please confirm your email first." };
  const res = await createParcelRequest(getListingDeps(), user.id, input);
  // Live straight away: tell travellers who saved a matching search. Held
  // requests get their alerts when staff approve them.
  if (res.ok && !res.data.heldForReview) {
    const id = res.data.id;
    after(async () => {
      try {
        await alertForNewListing(getAlertDeps(), id);
      } catch (err) {
        console.error("[parcels] alerts for a new request failed:", err);
      }
    });
  }
  return res;
}

export async function updateParcelRequestAction(
  id: string,
  input: unknown,
): Promise<ActionResult<ParcelRequestSaved>> {
  const user = await getCurrentUser();
  if (!user) return signedOut;
  const res = await updateParcelRequest(getListingDeps(), user.id, String(id), input);
  if (!res.ok) return res;
  const [row] = await getDb()
    .select({ slug: listing.slug })
    .from(listing)
    .where(eq(listing.id, String(id)));
  return {
    ok: true,
    data: { id: String(id), slug: row.slug, heldForReview: res.data.heldForReview },
  };
}

const TARGETS = ["paused", "published", "removed_by_publisher"] as const;

/** Pause, resume or remove one of your own parcel requests. */
export async function setParcelRequestStatusAction(
  id: string,
  to: (typeof TARGETS)[number],
): Promise<ActionResult> {
  const user = await getCurrentUser();
  if (!user) return signedOut;
  if (!TARGETS.includes(to)) return { ok: false, formError: "Unknown action." };
  // Only requests here; luggage space has its own page and rules.
  const [own] = await getDb()
    .select({ id: listing.id })
    .from(listing)
    .where(
      and(
        eq(listing.id, String(id)),
        eq(listing.publisherId, user.id),
        eq(listing.kind, "request"),
      ),
    );
  if (!own) return { ok: false, formError: "Parcel request not found." };
  return changeListingStatus(getDb(), {
    listingId: own.id,
    to,
    actor: "publisher",
    actorId: user.id,
    ownerId: user.id,
  });
}
