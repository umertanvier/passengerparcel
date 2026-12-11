"use server";

import { refresh } from "next/cache";
import { getCurrentUser } from "@/server/auth";
import { getPhoneDeps } from "@/server/phone";
import {
  confirmPhoneVerification,
  removeVerifiedPhone,
  startPhoneVerification,
  type PhoneResult,
} from "@/server/phone/service";

const signedOut = { ok: false, error: "Your session has ended. Please sign in again." } as const;

/** Texts a verification code to a number. */
export async function sendPhoneCodeAction(phone: string): Promise<PhoneResult> {
  const user = await getCurrentUser();
  if (!user) return signedOut;
  if (!user.emailVerified) return { ok: false, error: "Please confirm your email first." };
  return startPhoneVerification(getPhoneDeps(), user.id, String(phone).slice(0, 40));
}

/** Checks the code from the text. On success the number is saved as verified. */
export async function confirmPhoneCodeAction(phone: string, code: string): Promise<PhoneResult> {
  const user = await getCurrentUser();
  if (!user) return signedOut;
  return confirmPhoneVerification(
    getPhoneDeps(),
    user.id,
    String(phone).slice(0, 40),
    String(code).slice(0, 12),
  );
}

export async function removePhoneAction(id: string): Promise<{ ok: boolean }> {
  const user = await getCurrentUser();
  if (!user) return { ok: false };
  const ok = await removeVerifiedPhone(getPhoneDeps(), user.id, String(id));
  if (ok) refresh();
  return { ok };
}
