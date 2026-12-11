import { after } from "next/server";
import { and, eq } from "drizzle-orm";
import { env } from "@/env";
import { getDb } from "@/db";
import { payment } from "@/db/schema";
import { getPaypalOptions, getPaymentProvider } from "@/server/payments";
import { notifyAfterSettlement } from "@/server/payments/notify";
import { paypalEventToAction, verifyPaypalWebhook } from "@/server/payments/paypal";
import { WebhookSignatureError } from "@/server/payments/provider";
import {
  applyPaymentOutcome,
  reconcilePayment,
  type SettleResult,
} from "@/server/payments/service";

/**
 * PayPal webhook. In your PayPal app, add a webhook for this URL with:
 *   CHECKOUT.ORDER.APPROVED, PAYMENT.CAPTURE.COMPLETED,
 *   PAYMENT.CAPTURE.DENIED, PAYMENT.CAPTURE.DECLINED
 * Every message is checked with PayPal before we act on it, and each is
 * processed once even if PayPal sends it again.
 */
export async function POST(request: Request) {
  const paypal = getPaypalOptions();
  if (!paypal || !env.PAYPAL_WEBHOOK_ID) return new Response("Not configured", { status: 404 });

  const rawBody = await request.text();
  let event: Record<string, unknown>;
  try {
    event = await verifyPaypalWebhook(
      { ...paypal, webhookId: env.PAYPAL_WEBHOOK_ID },
      rawBody,
      request.headers,
    );
  } catch (err) {
    if (err instanceof WebhookSignatureError) return new Response(err.message, { status: 400 });
    // PayPal's check itself failed (network etc.): a 500 makes PayPal retry later.
    console.error("[payments] PayPal webhook verification failed:", err);
    return new Response("Verification unavailable", { status: 500 });
  }

  const db = getDb();
  try {
    const action = paypalEventToAction(event);
    let result: SettleResult = { result: "unchanged" };

    if (action.action === "capture") {
      // Someone approved the payment but may have closed the tab before
      // coming back: take the money now, but only for a payment still pending.
      const [p] = await db
        .select({ id: payment.id })
        .from(payment)
        .where(
          and(
            eq(payment.providerRef, action.orderId),
            eq(payment.provider, "paypal"),
            eq(payment.status, "pending"),
          ),
        );
      const provider = getPaymentProvider();
      if (p && provider) result = (await reconcilePayment({ db, provider }, p.id)) ?? result;
    } else if (action.action === "apply") {
      result = await applyPaymentOutcome(db, "paypal", action.outcome, { dedupeEvent: true });
    }

    if (result.result === "amount_mismatch" || result.result === "recorded") {
      console.warn(`[payments] needs review: ${JSON.stringify(result)}`);
    }
    after(() => notifyAfterSettlement(db, result));
    return Response.json({ received: true, result: result.result });
  } catch (err) {
    console.error("[payments] PayPal webhook processing failed:", err);
    return new Response("Processing failed", { status: 500 });
  }
}
