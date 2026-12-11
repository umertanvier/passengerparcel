import "server-only";
import { env } from "@/env";
import type { Database } from "@/db/create-db";
import { getEmailSender } from "@/server/email";
import {
  freeListingInReviewEmail,
  freeListingLiveEmail,
  listingInReviewEmail,
  listingLiveEmail,
} from "@/server/email/templates";
import { getAlertDeps } from "@/server/alerts";
import { alertForNewListing } from "@/server/alerts/service";
import { getReceiptEmailData, type FreePublishResult, type SettleResult } from "./service";

/** Emails the publisher once their payment has published the listing. Never throws. */
export async function notifyAfterSettlement(db: Database, result: SettleResult) {
  if (result.result === "held_for_review") {
    try {
      const data = await getReceiptEmailData(db, result.paymentId);
      if (data) {
        await getEmailSender()(
          listingInReviewEmail(data.email, {
            title: data.description.replace(/^Listing fee: /, ""),
            amount: data.amount,
            dashboardUrl: `${env.NEXT_PUBLIC_SITE_URL}/dashboard/listings`,
          }),
        );
      }
    } catch (err) {
      console.error("[payments] in-review email failed:", err);
    }
    return;
  }
  if (result.result !== "published") return;
  try {
    const data = await getReceiptEmailData(db, result.paymentId);
    if (!data || !data.paidAt) return;
    await getEmailSender()(
      listingLiveEmail(data.email, {
        listingUrl: `${env.NEXT_PUBLIC_SITE_URL}/listings/${data.slug}`,
        receiptUrl: `${env.NEXT_PUBLIC_SITE_URL}/dashboard/payments/${result.paymentId}`,
        title: data.description.replace(/^Listing fee: /, ""),
        amount: data.amount,
        paidAt: data.paidAt,
      }),
    );
  } catch (err) {
    console.error("[payments] listing-live email failed:", err);
  }
  // Saved-search alerts for the new listing. If this fails, the alerts cron catches up.
  try {
    await alertForNewListing(getAlertDeps(), result.listingId);
  } catch (err) {
    console.error("[alerts] instant alerts failed:", err);
  }
}

/** Free launch period: emails the publisher and sends saved-search alerts. Never throws. */
export async function notifyAfterFreePublish(email: string, result: FreePublishResult) {
  const site = env.NEXT_PUBLIC_SITE_URL;
  try {
    await getEmailSender()(
      result.heldForReview
        ? freeListingInReviewEmail(email, {
            title: result.title,
            dashboardUrl: `${site}/dashboard/listings`,
          })
        : freeListingLiveEmail(email, {
            title: result.title,
            listingUrl: `${site}/listings/${result.slug}`,
          }),
    );
  } catch (err) {
    console.error("[payments] free-listing email failed:", err);
  }
  if (result.heldForReview) return;
  try {
    await alertForNewListing(getAlertDeps(), result.listingId);
  } catch (err) {
    console.error("[alerts] instant alerts failed:", err);
  }
}
