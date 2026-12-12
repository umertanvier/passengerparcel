import { createHmac } from "node:crypto";
import { and, count, desc, eq, gt, isNull } from "drizzle-orm";
import { parsePhoneNumberWithError } from "libphonenumber-js/min";
import type { Database } from "@/db/create-db";
import { phoneOtp, verifiedPhone } from "@/db/schema";
import { normalisePhone } from "@/lib/validation/listing";
import type { Cipher } from "@/server/listings/crypto";
import type { SmsVerifier } from "./sms";

export type PhoneDeps = {
  db: Database;
  cipher: Cipher;
  /** Secret for hashing numbers, so they can be looked up without decrypting. */
  hashKey: Buffer;
  sms: SmsVerifier;
};

export const PHONE_LIMITS = {
  codeTtlMinutes: 10,
  resendAfterSeconds: 30,
  maxAttempts: 5,
  perUserPerHour: 5,
  perUserPerDay: 10,
  perNumberPerDay: 5,
} as const;

export type PhoneResult =
  { ok: true; phone: string; alreadyVerified?: boolean } | { ok: false; error: string };

/** Shown when phone verification is switched off (production without Twilio). */
export const PHONE_VERIFICATION_UNAVAILABLE =
  "Phone verification isn’t available yet, so WhatsApp and phone numbers can’t be added for now. Use email or in-app messages instead.";

export function hashPhone(hashKey: Buffer, e164: string) {
  return createHmac("sha256", hashKey).update(e164).digest("base64url");
}

export function formatPhone(e164: string) {
  try {
    return parsePhoneNumberWithError(e164).formatInternational();
  } catch {
    return e164;
  }
}

const INVALID = "Enter a valid mobile number with country code, e.g. +44 7911 123456";

/** Is this number (any format) verified for this user? */
export async function isPhoneVerified(
  deps: Pick<PhoneDeps, "db" | "hashKey">,
  userId: string,
  phone: string,
) {
  const e164 = normalisePhone(phone);
  if (!e164) return false;
  const [row] = await deps.db
    .select({ id: verifiedPhone.id })
    .from(verifiedPhone)
    .where(
      and(
        eq(verifiedPhone.userId, userId),
        eq(verifiedPhone.phoneHash, hashPhone(deps.hashKey, e164)),
      ),
    )
    .limit(1);
  return Boolean(row);
}

/** Texts a code to the number, within per-user and per-number limits. */
export async function startPhoneVerification(
  deps: PhoneDeps,
  userId: string,
  rawPhone: string,
  now = new Date(),
): Promise<PhoneResult> {
  const phone = normalisePhone(rawPhone);
  if (!phone) return { ok: false, error: INVALID };
  if (await isPhoneVerified(deps, userId, phone)) return { ok: true, phone, alreadyVerified: true };
  if (deps.sms.kind === "disabled") return { ok: false, error: PHONE_VERIFICATION_UNAVAILABLE };

  const { db } = deps;
  const phoneHash = hashPhone(deps.hashKey, phone);
  const ago = (ms: number) => new Date(now.getTime() - ms);
  const sentSince = async (ms: number, by: "user" | "number") => {
    const [{ n }] = await db
      .select({ n: count() })
      .from(phoneOtp)
      .where(
        and(
          by === "user" ? eq(phoneOtp.userId, userId) : eq(phoneOtp.phoneHash, phoneHash),
          gt(phoneOtp.createdAt, ago(ms)),
        ),
      );
    return n;
  };

  if ((await sentSince(PHONE_LIMITS.resendAfterSeconds * 1000, "user")) > 0) {
    return {
      ok: false,
      error: "We’ve just sent a code. Wait 30 seconds before asking for another.",
    };
  }
  if (
    (await sentSince(3600_000, "user")) >= PHONE_LIMITS.perUserPerHour ||
    (await sentSince(86_400_000, "user")) >= PHONE_LIMITS.perUserPerDay ||
    (await sentSince(86_400_000, "number")) >= PHONE_LIMITS.perNumberPerDay
  ) {
    return {
      ok: false,
      error: "You’ve asked for a lot of codes. Please try again later.",
    };
  }

  const sent = await deps.sms.start(phone);
  if (!sent.ok) {
    return {
      ok: false,
      error:
        sent.reason === "invalid_number"
          ? "We can’t send a text to this number. Use a mobile number that can receive SMS."
          : "We couldn’t send a code just now. Please try again in a few minutes.",
    };
  }
  await db.insert(phoneOtp).values({
    userId,
    phoneHash,
    expiresAt: new Date(now.getTime() + PHONE_LIMITS.codeTtlMinutes * 60_000),
    createdAt: now,
  });
  return { ok: true, phone };
}

/** Checks the code; on success the number is saved as verified for this user. */
export async function confirmPhoneVerification(
  deps: PhoneDeps,
  userId: string,
  rawPhone: string,
  rawCode: string,
  now = new Date(),
): Promise<PhoneResult> {
  if (deps.sms.kind === "disabled") return { ok: false, error: PHONE_VERIFICATION_UNAVAILABLE };
  const phone = normalisePhone(rawPhone);
  if (!phone) return { ok: false, error: INVALID };
  const code = rawCode.replace(/\s/g, "");
  if (!/^\d{4,10}$/.test(code))
    return { ok: false, error: "Enter the 6-digit code from the text." };

  const { db } = deps;
  const phoneHash = hashPhone(deps.hashKey, phone);
  const [otp] = await db
    .select()
    .from(phoneOtp)
    .where(
      and(
        eq(phoneOtp.userId, userId),
        eq(phoneOtp.phoneHash, phoneHash),
        isNull(phoneOtp.verifiedAt),
        gt(phoneOtp.expiresAt, now),
      ),
    )
    .orderBy(desc(phoneOtp.createdAt))
    .limit(1);
  const expired = { ok: false as const, error: "This code has expired. Ask for a new one." };
  if (!otp) return expired;
  if (otp.attempts >= PHONE_LIMITS.maxAttempts) {
    return { ok: false, error: "Too many wrong codes. Ask for a new one." };
  }
  await db
    .update(phoneOtp)
    .set({ attempts: otp.attempts + 1 })
    .where(eq(phoneOtp.id, otp.id));

  const result = await deps.sms.check(phone, code);
  if (result === "expired") return expired;
  if (result === "wrong") {
    const left = PHONE_LIMITS.maxAttempts - otp.attempts - 1;
    return {
      ok: false,
      error:
        left > 0
          ? "That code isn’t right. Check the text and try again."
          : "Too many wrong codes. Ask for a new one.",
    };
  }

  await db.transaction(async (tx) => {
    await tx.update(phoneOtp).set({ verifiedAt: now }).where(eq(phoneOtp.id, otp.id));
    await tx
      .insert(verifiedPhone)
      .values({ userId, phoneHash, phoneEncrypted: deps.cipher.encrypt(phone), verifiedAt: now })
      .onConflictDoUpdate({
        target: [verifiedPhone.userId, verifiedPhone.phoneHash],
        set: { verifiedAt: now },
      });
  });
  return { ok: true, phone };
}

export async function listVerifiedPhones(deps: Pick<PhoneDeps, "db" | "cipher">, userId: string) {
  const rows = await deps.db
    .select()
    .from(verifiedPhone)
    .where(eq(verifiedPhone.userId, userId))
    .orderBy(verifiedPhone.verifiedAt);
  return rows.map((r) => {
    const e164 = deps.cipher.decrypt(r.phoneEncrypted);
    return { id: r.id, e164, display: formatPhone(e164), verifiedAt: r.verifiedAt };
  });
}

/**
 * Forgets a verified number. Listings already showing it keep it, but it has
 * to be verified again before it can be added to a listing.
 */
export async function removeVerifiedPhone(deps: Pick<PhoneDeps, "db">, userId: string, id: string) {
  const removed = await deps.db
    .delete(verifiedPhone)
    .where(and(eq(verifiedPhone.id, id), eq(verifiedPhone.userId, userId)))
    .returning({ id: verifiedPhone.id });
  return removed.length > 0;
}
