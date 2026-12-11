"use server";

import { redirect } from "next/navigation";
import { after } from "next/server";
import { getDb } from "@/db";
import { getCurrentUser } from "@/server/auth";
import { isTestCheckoutEnabled } from "@/server/payments";
import { notifyAfterSettlement } from "@/server/payments/notify";
import { applyPaymentOutcome, getPaymentForTestCheckout } from "@/server/payments/service";

/**
 * DEVELOPMENT ONLY: completes the local test checkout. Uses the same
 * settlement code as the PayPal webhook, so the flow after payment is real.
 */
export async function completeTestCheckout(
  paymentId: string,
  choice: "pay" | "decline" | "cancel",
) {
  if (!isTestCheckoutEnabled()) return;
  const user = await getCurrentUser();
  const db = getDb();
  const p = await getPaymentForTestCheckout(db, String(paymentId));
  if (!user || !p || p.userId !== user.id || p.provider !== "test") return;

  if (choice === "cancel") {
    redirect(`/dashboard/listings/${p.listingId}/pay?cancelled=1`);
  }
  const result = await applyPaymentOutcome(db, "test", {
    eventId: `test:${p.id}:${choice}`,
    kind: choice === "pay" ? "paid" : "failed",
    paymentId: p.id,
    providerPaymentRef: choice === "pay" ? `test_pay_${p.id.slice(0, 8)}` : undefined,
    amountMinor: p.amountMinor,
    currencyCode: p.currencyCode,
    failureReason: choice === "decline" ? "card_declined_test" : undefined,
  });
  after(() => notifyAfterSettlement(db, result));
  redirect(`/dashboard/payments/${p.id}?from=checkout`);
}
