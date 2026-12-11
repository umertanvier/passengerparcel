import "server-only";
import { env } from "@/env";
import { getListingDeps, phoneHashKey } from "@/server/listings";
import { developmentVerifier, twilioVerifier, type SmsVerifier } from "./sms";
import type { PhoneDeps } from "./service";

function smsVerifier(): SmsVerifier {
  if (env.TWILIO_ACCOUNT_SID && env.TWILIO_AUTH_TOKEN && env.TWILIO_VERIFY_SERVICE_SID) {
    return twilioVerifier({
      accountSid: env.TWILIO_ACCOUNT_SID,
      authToken: env.TWILIO_AUTH_TOKEN,
      serviceSid: env.TWILIO_VERIFY_SERVICE_SID,
    });
  }
  if (env.APP_ENV === "production") throw new Error("Twilio Verify isn’t configured");
  return developmentVerifier();
}

export function getPhoneDeps(): PhoneDeps {
  const { db, cipher } = getListingDeps();
  return { db, cipher, hashKey: phoneHashKey(), sms: smsVerifier() };
}
