import "server-only";
import { env } from "@/env";
import { getAlertDeps } from "@/server/alerts";
import { alertForNewListing } from "@/server/alerts/service";
import { getEmailSender } from "@/server/email";
import { listingDecisionEmail, listingRemovedEmail } from "@/server/email/templates";

const site = () => env.NEXT_PUBLIC_SITE_URL;

/** Tells the publisher about a review decision, and sends alerts if it went live. Never throws. */
export async function notifyReviewDecision(opts: {
  approved: boolean;
  listingId: string;
  slug: string;
  label: string;
  publisherEmail: string;
  kind?: "space" | "request";
  reason?: string;
  refunded?: string[];
  /** Fees whose refund failed and will be done by hand. */
  failed?: string[];
}) {
  try {
    await getEmailSender()(
      listingDecisionEmail(opts.publisherEmail, {
        title: opts.label,
        approved: opts.approved,
        kind: opts.kind,
        reason: opts.reason,
        listingUrl: `${site()}${opts.kind === "request" ? "/parcels" : "/listings"}/${opts.slug}`,
        dashboardUrl: `${site()}${opts.kind === "request" ? "/dashboard/parcels" : "/dashboard/listings"}`,
        refunded: opts.refunded?.length ? opts.refunded.join(" + ") : undefined,
        refundDue: Boolean(opts.failed?.length),
      }),
    );
  } catch (err) {
    console.error("[admin] decision email failed:", err);
  }
  if (opts.approved) {
    try {
      await alertForNewListing(getAlertDeps(), opts.listingId);
    } catch (err) {
      console.error("[admin] alerts after approval failed:", err);
    }
  }
}

export async function notifyListingRemoved(opts: {
  label: string;
  publisherEmail: string;
  reason: string;
  kind?: "space" | "request";
}) {
  try {
    await getEmailSender()(
      listingRemovedEmail(opts.publisherEmail, {
        title: opts.label,
        reason: opts.reason,
        kind: opts.kind,
        dashboardUrl: `${site()}${opts.kind === "request" ? "/dashboard/parcels" : "/dashboard/listings"}`,
      }),
    );
  } catch (err) {
    console.error("[admin] removal email failed:", err);
  }
}
