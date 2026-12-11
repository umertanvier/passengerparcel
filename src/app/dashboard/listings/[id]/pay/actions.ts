"use server";

import { after } from "next/server";
import { getCurrentUser } from "@/server/auth";
import { getDb } from "@/db";
import { getFreeListingsUntil, getPaymentDeps } from "@/server/payments";
import { notifyAfterFreePublish } from "@/server/payments/notify";
import { publishFreeListing, startListingCheckout } from "@/server/payments/service";
import type { ActionResult } from "@/server/listings/service";

/** Opens a checkout for the listing fee and returns the payment page URL. */
export async function startCheckoutAction(
  listingId: string,
): Promise<ActionResult<{ url: string }>> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, formError: "Your session has ended. Please sign in again." };
  if (!user.emailVerified) return { ok: false, formError: "Please confirm your email first." };
  if (getFreeListingsUntil()) return publishFreeAction(listingId);
  const deps = getPaymentDeps();
  if (!deps) return { ok: false, formError: "Payments aren’t open yet. Please try again later." };
  const result = await startListingCheckout(deps, user, String(listingId));
  return result.ok ? { ok: true, data: { url: result.data.url } } : result;
}

/** Free launch period: publishes the listing without a fee. Returns where to go next. */
export async function publishFreeAction(listingId: string): Promise<ActionResult<{ url: string }>> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, formError: "Your session has ended. Please sign in again." };
  if (!user.emailVerified) return { ok: false, formError: "Please confirm your email first." };
  const result = await publishFreeListing(
    getDb(),
    user.id,
    String(listingId),
    getFreeListingsUntil(),
  );
  if (!result.ok) return result;
  after(() => notifyAfterFreePublish(user.email, result.data));
  return {
    ok: true,
    data: {
      url: `/dashboard/listings?${result.data.heldForReview ? "inReview" : "published"}=1`,
    },
  };
}
