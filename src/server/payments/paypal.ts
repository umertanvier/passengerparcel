import { toMinorUnits } from "@/lib/listing-rules";
import {
  WebhookSignatureError,
  type CheckoutRequest,
  type PaymentOutcome,
  type PaymentProvider,
} from "./provider";

/**
 * PayPal Checkout through PayPal's REST API (Orders v2, no SDK needed).
 * Money goes straight into the PayPal Business account that owns the API keys.
 *
 * Flow:
 *  1. createCheckout creates an order and returns PayPal's approval page.
 *     There people pay with their PayPal balance, or with a card without a
 *     PayPal account (guest checkout).
 *  2. PayPal sends them back to our return page. The order is now "approved"
 *     but no money has moved yet.
 *  3. retrieveCheckout "captures" it (takes the money). Both the return page and
 *     the CHECKOUT.ORDER.APPROVED webhook call it, and only while our payment
 *     is still pending, so an old or replaced order is never charged.
 *     Capturing is idempotent on PayPal's side as well.
 *
 * Card and PayPal login details are entered on PayPal's pages and never reach us.
 */

export type PaypalEnvironment = "sandbox" | "live";

const API_BASE: Record<PaypalEnvironment, string> = {
  sandbox: "https://api-m.sandbox.paypal.com",
  live: "https://api-m.paypal.com",
};

/**
 * Currencies PayPal accepts for payments, with PayPal's number of decimals.
 * Only those where PayPal's decimals match ISO 4217 are listed (HUF and TWD
 * are left out: PayPal wants whole numbers there, ISO uses two decimals).
 */
export const PAYPAL_CURRENCY_DECIMALS: Record<string, number> = {
  AUD: 2,
  BRL: 2,
  CAD: 2,
  CHF: 2,
  CNY: 2,
  CZK: 2,
  DKK: 2,
  EUR: 2,
  GBP: 2,
  HKD: 2,
  ILS: 2,
  JPY: 0,
  MXN: 2,
  MYR: 2,
  NOK: 2,
  NZD: 2,
  PHP: 2,
  PLN: 2,
  SEK: 2,
  SGD: 2,
  THB: 2,
  USD: 2,
};

export function paypalSupportsCurrency(code: string) {
  return Object.hasOwn(PAYPAL_CURRENCY_DECIMALS, code.toUpperCase());
}

/** 1250 USD minor units → "12.50". */
export function toPaypalAmount(amountMinor: number, currencyCode: string): string {
  const decimals = PAYPAL_CURRENCY_DECIMALS[currencyCode.toUpperCase()];
  if (decimals === undefined) throw new Error(`PayPal doesn't accept ${currencyCode}`);
  if (!Number.isSafeInteger(amountMinor) || amountMinor <= 0) throw new Error("Invalid amount");
  const whole = Math.floor(amountMinor / 10 ** decimals);
  const fraction = String(amountMinor % 10 ** decimals).padStart(decimals, "0");
  return decimals ? `${whole}.${fraction}` : String(whole);
}

/** "12.50" USD → 1250. Undefined if it can't be read. */
export function fromPaypalAmount(value: unknown, currencyCode: unknown): number | undefined {
  if (typeof value !== "string" || typeof currencyCode !== "string") return undefined;
  const decimals = PAYPAL_CURRENCY_DECIMALS[currencyCode.toUpperCase()];
  if (decimals === undefined) return undefined;
  return toMinorUnits(value, decimals) ?? undefined;
}

type FetchLike = typeof fetch;
type Json = Record<string, unknown>;

export class PaypalApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly issue?: string,
  ) {
    super(message);
    this.name = "PaypalApiError";
  }
}

/** Access tokens last about 9 hours; reuse them across requests. */
const tokenCache = new Map<string, { token: string; expiresAt: number }>();

export type PaypalOptions = {
  clientId: string;
  clientSecret: string;
  environment: PaypalEnvironment;
  fetchImpl?: FetchLike;
};

function createClient(opts: PaypalOptions) {
  const doFetch = opts.fetchImpl ?? fetch;
  const base = API_BASE[opts.environment];
  const cacheKey = `${opts.environment}:${opts.clientId}`;

  async function accessToken(): Promise<string> {
    const cached = tokenCache.get(cacheKey);
    if (cached && cached.expiresAt > Date.now() + 60_000) return cached.token;
    const res = await doFetch(`${base}/v1/oauth2/token`, {
      method: "POST",
      headers: {
        Authorization: `Basic ${Buffer.from(`${opts.clientId}:${opts.clientSecret}`).toString("base64")}`,
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: new URLSearchParams({ grant_type: "client_credentials" }),
    });
    const json = (await res.json().catch(() => ({}))) as Json;
    if (!res.ok || typeof json.access_token !== "string") {
      throw new PaypalApiError(
        `PayPal sign-in failed (${res.status}). Check PAYPAL_CLIENT_ID, PAYPAL_CLIENT_SECRET and PAYPAL_ENVIRONMENT.`,
        res.status,
      );
    }
    const lifetime = typeof json.expires_in === "number" ? json.expires_in : 3000;
    tokenCache.set(cacheKey, { token: json.access_token, expiresAt: Date.now() + lifetime * 1000 });
    return json.access_token;
  }

  async function call(
    method: "GET" | "POST",
    path: string,
    body?: unknown,
    requestId?: string,
  ): Promise<Json> {
    const res = await doFetch(`${base}${path}`, {
      method,
      headers: {
        Authorization: `Bearer ${await accessToken()}`,
        "Content-Type": "application/json",
        Prefer: "return=representation",
        // Makes retries safe: PayPal returns the first result for a repeated id.
        ...(requestId ? { "PayPal-Request-Id": requestId } : {}),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const json = (await res.json().catch(() => ({}))) as Json;
    if (!res.ok) {
      const details = json.details as { issue?: string; description?: string }[] | undefined;
      const issue = details?.[0]?.issue;
      throw new PaypalApiError(
        `PayPal ${method} ${path} failed (${res.status})${issue ? `: ${issue}` : ""}`,
        res.status,
        issue,
      );
    }
    return json;
  }

  return { call };
}

export function createPaypalProvider(opts: PaypalOptions): PaymentProvider {
  const { call } = createClient(opts);

  async function getOrder(orderId: string) {
    return call("GET", `/v2/checkout/orders/${encodeURIComponent(orderId)}`);
  }

  return {
    name: "paypal",
    supportsCurrency: paypalSupportsCurrency,

    async createCheckout(req: CheckoutRequest) {
      const order = await call(
        "POST",
        "/v2/checkout/orders",
        {
          intent: "CAPTURE",
          purchase_units: [
            {
              reference_id: req.paymentId,
              // Echoed back on the capture and its webhooks.
              custom_id: req.paymentId,
              // PayPal refuses a second payment with the same invoice id, so a
              // fee can never be charged twice for one payment record.
              invoice_id: req.paymentId,
              description: req.description.slice(0, 127),
              amount: {
                currency_code: req.currencyCode.toUpperCase(),
                value: toPaypalAmount(req.amountMinor, req.currencyCode),
              },
            },
          ],
          payment_source: {
            paypal: {
              email_address: req.customerEmail,
              experience_context: {
                brand_name: "PassengerParcel",
                user_action: "PAY_NOW",
                shipping_preference: "NO_SHIPPING",
                landing_page: "NO_PREFERENCE",
                return_url: req.successUrl,
                cancel_url: req.cancelUrl,
              },
            },
          },
        },
        `order-${req.paymentId}`,
      );
      const links = (order.links ?? []) as { rel?: string; href?: string }[];
      const approve = links.find((l) => l.rel === "payer-action" || l.rel === "approve")?.href;
      if (typeof order.id !== "string" || !approve) {
        throw new Error("PayPal returned an unexpected order");
      }
      return { ref: order.id, url: approve };
    },

    async cancelCheckout() {
      // PayPal has no API to cancel an order nobody has approved yet; it simply
      // expires. We never capture an order whose payment isn't pending, so an
      // old order can't take money even if someone approves it later.
    },

    async retrieveCheckout(ref: string) {
      let order = await getOrder(ref);
      if (order.status === "APPROVED") {
        try {
          order = await call(
            "POST",
            `/v2/checkout/orders/${encodeURIComponent(ref)}/capture`,
            {},
            `capture-${ref}`,
          );
        } catch (err) {
          if (err instanceof PaypalApiError && err.issue === "ORDER_ALREADY_CAPTURED") {
            order = await getOrder(ref);
          } else if (
            err instanceof PaypalApiError &&
            (err.issue === "INSTRUMENT_DECLINED" || err.issue === "PAYER_ACTION_REQUIRED")
          ) {
            return {
              eventId: `capture:${ref}:declined`,
              kind: "failed",
              ref,
              failureReason: "payment_declined",
            };
          } else {
            throw err;
          }
        }
      }
      return orderOutcome(order);
    },

    async refund(req) {
      let captureId = req.providerPaymentRef;
      if (!captureId) captureId = firstCapture(await getOrder(req.checkoutRef))?.id ?? null;
      if (!captureId) throw new Error("PayPal payment has no capture to refund");
      // An empty body refunds the full captured amount.
      const refund = await call(
        "POST",
        `/v2/payments/captures/${encodeURIComponent(captureId)}/refund`,
        {},
        req.idempotencyKey,
      );
      if (typeof refund.id !== "string") throw new Error("PayPal returned an unexpected refund");
      return { refundRef: refund.id };
    },
  };
}

type Capture = {
  id?: string;
  status?: string;
  amount?: { value?: string; currency_code?: string };
};

function firstCapture(order: Json): Capture | undefined {
  const units = (order.purchase_units ?? []) as { payments?: { captures?: Capture[] } }[];
  return units[0]?.payments?.captures?.[0];
}

function paymentIdOf(order: Json): string | undefined {
  const units = (order.purchase_units ?? []) as { custom_id?: string; reference_id?: string }[];
  return units[0]?.custom_id ?? units[0]?.reference_id;
}

/** Turns an order (after a capture attempt) into a payment outcome. */
export function orderOutcome(order: Json): PaymentOutcome {
  const ref = typeof order.id === "string" ? order.id : undefined;
  const status = String(order.status ?? "");
  const eventId = `order:${ref}:${status}`;
  const paymentId = paymentIdOf(order);
  if (status === "VOIDED") {
    return { eventId, kind: "expired", ref, paymentId, failureReason: "checkout_expired" };
  }
  if (status !== "COMPLETED") return { eventId, kind: "ignored", ref, paymentId };
  return captureOutcome(eventId, firstCapture(order), { ref, paymentId });
}

function captureOutcome(
  eventId: string,
  capture: Capture | undefined,
  ids: { ref?: string; paymentId?: string },
): PaymentOutcome {
  const base = {
    eventId,
    ...ids,
    providerPaymentRef: capture?.id,
    amountMinor: fromPaypalAmount(capture?.amount?.value, capture?.amount?.currency_code),
    currencyCode: capture?.amount?.currency_code?.toUpperCase(),
  };
  switch (capture?.status) {
    case "COMPLETED":
      return { ...base, kind: "paid" };
    case "DECLINED":
    case "FAILED":
      return { ...base, kind: "failed", failureReason: "payment_declined" };
    default:
      // PENDING (e.g. PayPal is reviewing it): wait for PAYMENT.CAPTURE.COMPLETED.
      return { ...base, kind: "ignored" };
  }
}

/**
 * Asks PayPal whether a webhook really came from PayPal (and was sent to
 * our webhook). Throws WebhookSignatureError if not. Returns the event.
 */
export async function verifyPaypalWebhook(
  opts: PaypalOptions & { webhookId: string },
  rawBody: string,
  headers: Headers,
): Promise<Json> {
  const get = (name: string) => headers.get(name);
  const required = [
    "paypal-auth-algo",
    "paypal-cert-url",
    "paypal-transmission-id",
    "paypal-transmission-sig",
    "paypal-transmission-time",
  ];
  if (required.some((h) => !get(h))) throw new WebhookSignatureError("Missing PayPal headers");
  let event: Json;
  try {
    event = JSON.parse(rawBody) as Json;
  } catch {
    throw new WebhookSignatureError("Body isn't JSON");
  }
  const { call } = createClient(opts);
  const result = await call("POST", "/v1/notifications/verify-webhook-signature", {
    auth_algo: get("paypal-auth-algo"),
    cert_url: get("paypal-cert-url"),
    transmission_id: get("paypal-transmission-id"),
    transmission_sig: get("paypal-transmission-sig"),
    transmission_time: get("paypal-transmission-time"),
    webhook_id: opts.webhookId,
    webhook_event: event,
  });
  if (result.verification_status !== "SUCCESS") throw new WebhookSignatureError();
  return event;
}

/**
 * What a verified PayPal webhook asks us to do:
 *  - "capture": an order was approved; capture it if our payment is still pending;
 *  - "apply": a capture finished (or was declined); record the outcome.
 */
export type PaypalWebhookAction =
  | { action: "capture"; orderId: string }
  | { action: "apply"; outcome: PaymentOutcome }
  | { action: "ignore" };

export function paypalEventToAction(event: Json): PaypalWebhookAction {
  const eventId = String(event.id ?? "");
  const type = String(event.event_type ?? "");
  const resource = (event.resource ?? {}) as Json;
  switch (type) {
    case "CHECKOUT.ORDER.APPROVED":
      return typeof resource.id === "string"
        ? { action: "capture", orderId: resource.id }
        : { action: "ignore" };
    case "PAYMENT.CAPTURE.COMPLETED":
    case "PAYMENT.CAPTURE.DENIED":
    case "PAYMENT.CAPTURE.DECLINED": {
      const related = (resource.supplementary_data as { related_ids?: { order_id?: string } })
        ?.related_ids;
      return {
        action: "apply",
        outcome: captureOutcome(eventId, resource as Capture, {
          ref: related?.order_id,
          paymentId: typeof resource.custom_id === "string" ? resource.custom_id : undefined,
        }),
      };
    }
    default:
      return { action: "ignore" };
  }
}
