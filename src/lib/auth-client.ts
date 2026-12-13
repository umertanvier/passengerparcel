"use client";

import { createAuthClient } from "better-auth/react";
import { adminClient } from "better-auth/client/plugins";
import { ac, roles } from "@/server/auth/permissions";
import { requestFailedMessage } from "@/lib/use-action";

/** Browser-side auth client. Talks to /api/auth on the same origin. */
export const authClient = createAuthClient({
  plugins: [adminClient({ ac, roles })],
  fetchOptions: {
    // A dropped connection becomes an ordinary error, so forms show a message
    // instead of staying stuck on "Signing in…".
    customFetchImpl: (input, init) =>
      fetch(input, init).catch(() =>
        Response.json({ code: "REQUEST_FAILED", message: requestFailedMessage() }, { status: 503 }),
      ),
  },
});

/** Turns Better Auth error codes into friendly messages. */
export function authErrorMessage(
  error: { code?: string; message?: string; status?: number } | null,
) {
  if (!error) return "Something went wrong. Please try again.";
  if (error.status === 429) return "Too many attempts. Please wait a few minutes and try again.";
  switch (error.code) {
    case "REQUEST_FAILED":
      return requestFailedMessage();
    case "INVALID_EMAIL_OR_PASSWORD":
      return "That email and password don’t match. Check them and try again.";
    case "EMAIL_NOT_VERIFIED":
      return "Please confirm your email address first. We’ve sent you a new link.";
    case "PASSWORD_TOO_SHORT":
      return "That password is too short.";
    case "INVALID_PASSWORD":
      return "Your current password is incorrect.";
    case "INVALID_TOKEN":
      return "This link is invalid or has expired. Please request a new one.";
    case "BANNED_USER":
      return "This account has been suspended. Contact support if you think this is a mistake.";
    case "MISSING_RESPONSE":
    case "VERIFICATION_FAILED":
      return "Please complete the security check and try again.";
    case "SESSION_NOT_FRESH":
      return "For your safety, please sign out and sign in again, then try that again.";
    case "FAILED_TO_UNLINK_LAST_ACCOUNT":
      return "That’s your only way to sign in. Set a password first, then you can disconnect it.";
    case "SOCIAL_ACCOUNT_ALREADY_LINKED":
      return "That account is already connected to a different PassengerParcel account.";
    case "LINKING_NOT_ALLOWED":
    case "LINKING_DIFFERENT_EMAILS_NOT_ALLOWED":
      return "That account couldn’t be connected. It must use the same, confirmed email as your PassengerParcel account.";
    default:
      return error.message || "Something went wrong. Please try again.";
  }
}
