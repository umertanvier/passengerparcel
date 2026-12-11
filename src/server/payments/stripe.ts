import { createHmac, timingSafeEqual } from "node:crypto";
import {
  WebhookSignatureError,
  type CheckoutRequest,
  type PaymentOutcome,
  type PaymentProvider,
} from "./provider";

/**
 * Stripe Checkout through Stripe's HTTP API (no SDK needed). Card details are
 * entered on Stripe's hosted page and never reach our servers.
 *
 * Amounts: we store ISO 4217 minor units, which is what Stripe expects for
 * almost every currency. Before adding a fee rule for a currency, check it is
 * on Stripe's supported list for your account and is not one of Stripe's
 * "special case" currencies (e.g. ISK, HUF, TWD, UGX, or three-decimal ones).
 */
const API = "https://api.stripe.com/v1";
/** How old a signed webhook may be before we reject it (Stripe's default). */
const SIGNATURE_TOLERANCE_SECONDS = 300;

type FetchLike = typeof fetch;

export function createStripeProvider(opts: {
  secretKey: string;
  fetchImpl?: FetchLike;
}): PaymentProvider {
  const doFetch = opts.fetchImpl ?? fetch;

  async function call(
    method: "GET" | "POST",
    path: string,
    body?: URLSearchParams,
    idempotencyKey?: string,
  ) {
    const res = await doFetch(`${API}${path}`, {
      method,
      headers: {
        Authorization: `Bearer ${opts.secretKey}`,
        ...(body ? { "Content-Type": "application/x-www-form-urlencoded" } : {}),
        ...(idempotencyKey ? { "Idempotency-Key": idempotencyKey } : {}),
      },
      body,
    });
    const json = (await res.json().catch(() => ({}))) as Record<string, unknown>;
    if (!res.ok) {
      const message = (json.error as { message?: string } | undefined)?.message;
      throw new Error(
        `Stripe ${method} ${path} failed (${res.status})${message ? `: ${message}` : ""}`,
      );
    }
    return json;
  }

  return {
    name: "stripe",

    async createCheckout(req: CheckoutRequest) {
      const body = new URLSearchParams({
        mode: "payment",
        "line_items[0][quantity]": "1",
        "line_items[0][price_data][currency]": req.currencyCode.toLowerCase(),
        "line_items[0][price_data][unit_amount]": String(req.amountMinor),
        "line_items[0][price_data][product_data][name]": req.description.slice(0, 250),
        success_url: req.successUrl,
        cancel_url: req.cancelUrl,
        client_reference_id: req.paymentId,
        "metadata[payment_id]": req.paymentId,
        "payment_intent_data[metadata][payment_id]": req.paymentId,
        customer_email: req.customerEmail,
        expires_at: String(Math.floor(req.expiresAt.getTime() / 1000)),
      });
      const session = await call("POST", "/checkout/sessions", body);
      if (typeof session.id !== "string" || typeof session.url !== "string") {
        throw new Error("Stripe returned an unexpected checkout session");
      }
      return { ref: session.id, url: session.url };
    },

    async cancelCheckout(ref: string) {
      await call("POST", `/checkout/sessions/${encodeURIComponent(ref)}/expire`).catch(() => {
        // Already completed or expired: nothing to do.
      });
    },

    async retrieveCheckout(ref: string) {
      const session = await call("GET", `/checkout/sessions/${encodeURIComponent(ref)}`);
      return sessionOutcome(`retrieve:${ref}:${String(session.status)}`, session, null);
    },

    async refund(req) {
      let paymentIntent = req.providerPaymentRef;
      if (!paymentIntent) {
        const session = await call(
          "GET",
          `/checkout/sessions/${encodeURIComponent(req.checkoutRef)}`,
        );
        paymentIntent = typeof session.payment_intent === "string" ? session.payment_intent : null;
      }
      if (!paymentIntent) throw new Error("Stripe payment has no payment intent to refund");
      const refund = await call(
        "POST",
        "/refunds",
        new URLSearchParams({ payment_intent: paymentIntent, amount: String(req.amountMinor) }),
        req.idempotencyKey,
      );
      if (typeof refund.id !== "string") throw new Error("Stripe returned an unexpected refund");
      return { refundRef: refund.id };
    },
  };
}

/**
 * Checks the `Stripe-Signature` header (HMAC-SHA256 of "timestamp.body") and
 * returns the parsed event. Throws WebhookSignatureError if it doesn't match.
 */
export function verifyStripeWebhook(
  rawBody: string,
  signatureHeader: string | null,
  webhookSecret: string,
  now = new Date(),
): Record<string, unknown> {
  if (!signatureHeader) throw new WebhookSignatureError("Missing Stripe-Signature header");
  const parts = signatureHeader.split(",").map((p) => p.trim().split("=") as [string, string]);
  const timestamp = parts.find(([k]) => k === "t")?.[1];
  const signatures = parts.filter(([k]) => k === "v1").map(([, v]) => v);
  if (!timestamp || signatures.length === 0) {
    throw new WebhookSignatureError("Malformed Stripe-Signature header");
  }
  const age = Math.abs(now.getTime() / 1000 - Number(timestamp));
  if (!Number.isFinite(age) || age > SIGNATURE_TOLERANCE_SECONDS) {
    throw new WebhookSignatureError("Webhook timestamp outside the allowed window");
  }
  const expected = createHmac("sha256", webhookSecret)
    .update(`${timestamp}.${rawBody}`, "utf8")
    .digest();
  const matches = signatures.some((sig) => {
    const given = Buffer.from(sig, "hex");
    return given.length === expected.length && timingSafeEqual(given, expected);
  });
  if (!matches) throw new WebhookSignatureError();
  return JSON.parse(rawBody) as Record<string, unknown>;
}

/** Turns a verified Stripe event into a payment outcome. */
export function stripeEventToOutcome(event: Record<string, unknown>): PaymentOutcome {
  const eventId = String(event.id ?? "");
  const type = String(event.type ?? "");
  const session = ((event.data as { object?: Record<string, unknown> } | undefined)?.object ??
    {}) as Record<string, unknown>;
  switch (type) {
    case "checkout.session.completed":
    case "checkout.session.async_payment_succeeded":
      return sessionOutcome(eventId, session, null);
    case "checkout.session.async_payment_failed":
      return sessionOutcome(eventId, session, "failed");
    case "checkout.session.expired":
      return sessionOutcome(eventId, session, "expired");
    default:
      return { eventId, kind: "ignored" };
  }
}

function sessionOutcome(
  eventId: string,
  session: Record<string, unknown>,
  forced: "failed" | "expired" | null,
): PaymentOutcome {
  const metadata = (session.metadata ?? {}) as Record<string, string>;
  const paymentId = metadata.payment_id ?? (session.client_reference_id as string | undefined);
  const base = {
    eventId,
    paymentId,
    ref: typeof session.id === "string" ? session.id : undefined,
    providerPaymentRef:
      typeof session.payment_intent === "string" ? session.payment_intent : undefined,
    amountMinor: typeof session.amount_total === "number" ? session.amount_total : undefined,
    currencyCode: typeof session.currency === "string" ? session.currency.toUpperCase() : undefined,
  };
  if (forced === "failed") return { ...base, kind: "failed", failureReason: "payment_failed" };
  if (forced === "expired" || session.status === "expired") {
    return { ...base, kind: "expired", failureReason: "checkout_expired" };
  }
  // "completed" with payment_status "unpaid" means a delayed method (e.g. bank
  // debit) is still processing: wait for async_payment_succeeded/failed.
  if (session.payment_status === "paid" || session.payment_status === "no_payment_required") {
    return { ...base, kind: "paid" };
  }
  return { ...base, kind: "ignored" };
}
