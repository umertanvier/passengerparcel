import "server-only";
import { env } from "@/env";
import { getListingDeps, phoneHashKey } from "@/server/listings";
import { developmentVerifier, disabledVerifier, twilioVerifier, type SmsVerifier } from "./sms";
import type { PhoneDeps } from "./service";

const twilioConfigured = () =>
  Boolean(env.TWILIO_ACCOUNT_SID && env.TWILIO_AUTH_TOKEN && env.TWILIO_VERIFY_SERVICE_SID);

/**
 * Can members verify new numbers by text? Always in development (codes go to
 * /dev/mailbox). In production only when Twilio Verify is configured.
 */
export function isPhoneVerificationAvailable(): boolean {
  return twilioConfigured() || env.APP_ENV !== "production";
}

function smsVerifier(): SmsVerifier {
  if (twilioConfigured()) {
    return twilioVerifier({
      accountSid: env.TWILIO_ACCOUNT_SID!,
      authToken: env.TWILIO_AUTH_TOKEN!,
      serviceSid: env.TWILIO_VERIFY_SERVICE_SID!,
    });
  }
  // Production without Twilio: verification is off. Never fall back to the
  // development stand-in, which would let anyone "verify" any number.
  if (env.APP_ENV === "production") return disabledVerifier();
  return developmentVerifier();
}

export function getPhoneDeps(): PhoneDeps {
  const { db, cipher } = getListingDeps();
  return { db, cipher, hashKey: phoneHashKey(), sms: smsVerifier() };
}
