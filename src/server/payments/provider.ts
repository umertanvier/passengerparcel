/**
 * Payment provider boundary. The app talks to providers only through this
 * interface, so the provider (PayPal today; a Stripe implementation is kept in
 * stripe.ts) can be swapped without touching the listing or fee logic.
 */

export type CheckoutRequest = {
  paymentId: string;
  amountMinor: number;
  currencyCode: string;
  /** Shown on the provider's checkout page, e.g. "Listing fee: London → Lagos, 15 Jan 2027". */
  description: string;
  customerEmail: string;
  successUrl: string;
  cancelUrl: string;
  /** When the checkout page stops accepting payment. */
  expiresAt: Date;
};

export type CheckoutSession = { ref: string; url: string };

/** A provider notification, normalised. */
export type PaymentOutcome = {
  /** Provider's event id, for de-duplication. */
  eventId: string;
  kind: "paid" | "failed" | "expired" | "ignored";
  /** Our payment id, if the provider echoed it back. */
  paymentId?: string;
  /** Provider's checkout reference. */
  ref?: string;
  providerPaymentRef?: string;
  amountMinor?: number;
  currencyCode?: string;
  failureReason?: string;
};

export interface PaymentProvider {
  readonly name: string;
  /** Whether the provider can take payments in this currency. Missing: any currency. */
  supportsCurrency?(currencyCode: string): boolean;
  createCheckout(request: CheckoutRequest): Promise<CheckoutSession>;
  /** Stop an older checkout page from taking payment. Best effort. */
  cancelCheckout(ref: string): Promise<void>;
  /** Ask the provider for a checkout's current state (used when the webhook is slow). */
  retrieveCheckout(ref: string): Promise<PaymentOutcome | null>;
  /**
   * Refund a completed payment in full. `idempotencyKey` makes retries safe:
   * the same key never refunds twice. Returns the provider's refund id.
   */
  refund(req: {
    providerPaymentRef: string | null;
    checkoutRef: string;
    amountMinor: number;
    idempotencyKey: string;
  }): Promise<{ refundRef: string }>;
}

export class WebhookSignatureError extends Error {
  constructor(message = "Invalid webhook signature") {
    super(message);
    this.name = "WebhookSignatureError";
  }
}
