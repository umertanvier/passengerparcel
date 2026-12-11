import type { PaymentProvider } from "./provider";

/**
 * Local test checkout, used when no Stripe key is configured outside
 * production. It sends you to /dev/checkout/<id>, a clearly labelled page
 * where you choose "pay" or "decline". No money moves and no card is asked for.
 */
export function createTestProvider(siteUrl: string): PaymentProvider {
  return {
    name: "test",
    async createCheckout(req) {
      return { ref: `test_${req.paymentId}`, url: `${siteUrl}/dev/checkout/${req.paymentId}` };
    },
    async cancelCheckout() {},
    async retrieveCheckout() {
      return null;
    },
    async refund(req) {
      // No money moved, so there is nothing to send back.
      return { refundRef: `test_refund_${req.idempotencyKey}` };
    },
  };
}
