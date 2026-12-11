import "server-only";
import { env } from "@/env";
import { getDb } from "@/db";
import { isFreePeriod, parseFreeUntil } from "@/lib/launch-offer";
import type { PaymentProvider } from "./provider";
import { createPaypalProvider, type PaypalOptions } from "./paypal";
import { createTestProvider } from "./test-provider";
import type { PaymentDeps } from "./service";

/** PayPal settings, or null when PayPal isn't set up. */
export function getPaypalOptions(): PaypalOptions | null {
  if (!env.PAYPAL_CLIENT_ID || !env.PAYPAL_CLIENT_SECRET) return null;
  return {
    clientId: env.PAYPAL_CLIENT_ID,
    clientSecret: env.PAYPAL_CLIENT_SECRET,
    environment: env.PAYPAL_ENVIRONMENT,
  };
}

/**
 * The payment provider for this deployment: PayPal when keys are set, the
 * local test checkout in development/demo without keys, otherwise none.
 */
export function getPaymentProvider(): PaymentProvider | null {
  const paypal = getPaypalOptions();
  if (paypal) return createPaypalProvider(paypal);
  if (env.APP_ENV !== "production") return createTestProvider(env.NEXT_PUBLIC_SITE_URL);
  return null;
}

/** When the free launch period ends, if it's still running. Null once fees apply. */
export function getFreeListingsUntil(now = new Date()): Date | null {
  const until = parseFreeUntil(env.FREE_LISTINGS_UNTIL);
  return isFreePeriod(until, now) ? until : null;
}

export function isTestCheckoutEnabled() {
  return !getPaypalOptions() && env.APP_ENV !== "production";
}

export function getPaymentDeps(): PaymentDeps | null {
  const provider = getPaymentProvider();
  return provider ? { db: getDb(), provider, siteUrl: env.NEXT_PUBLIC_SITE_URL } : null;
}
