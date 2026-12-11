"use server";

import { headers } from "next/headers";
import { refresh } from "next/cache";
import { getAuth, getCurrentUser } from "@/server/auth";
import { resetPasswordSchema } from "@/lib/validation/auth";

export type SetPasswordResult =
  { ok: true } | { ok: false; formError?: string; errors?: Record<string, string> };

/**
 * Adds a password to an account that was created with Google or Facebook,
 * so the person can also sign in with their email. Better Auth only allows
 * this from the server, and only if the account has no password yet.
 */
export async function setPasswordAction(input: {
  password: string;
  confirm: string;
}): Promise<SetPasswordResult> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, formError: "Your session has ended. Please sign in again." };

  const parsed = resetPasswordSchema.safeParse({
    password: String(input.password ?? ""),
    confirm: String(input.confirm ?? ""),
  });
  if (!parsed.success) {
    const errors: Record<string, string> = {};
    for (const issue of parsed.error.issues) {
      const key = String(issue.path[0] ?? "password");
      errors[key] ??= issue.message;
    }
    return { ok: false, errors };
  }

  try {
    await getAuth().api.setPassword({
      body: { newPassword: parsed.data.password },
      headers: await headers(),
    });
  } catch (error) {
    const code = (error as { body?: { code?: string } }).body?.code;
    if (code === "PASSWORD_ALREADY_SET") {
      return { ok: false, formError: "This account already has a password. Use Change password." };
    }
    if (code === "SESSION_NOT_FRESH") {
      return {
        ok: false,
        formError: "For your safety, please sign out and sign in again, then set your password.",
      };
    }
    return { ok: false, formError: "We couldn’t set your password. Please try again." };
  }
  refresh();
  return { ok: true };
}
