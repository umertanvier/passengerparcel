import { displayNameSchema } from "@/lib/validation/auth";

/** One-click sign-in providers. Shared by the auth server and the buttons. */
export const SOCIAL_PROVIDERS = {
  google: { label: "Google" },
  facebook: { label: "Facebook" },
} as const;

/**
 * Facebook sign-in is switched off until Meta verifies the business and the app
 * can be published. Before that, only people with a role on the app can use it.
 * Set to true to bring the button back; the keys are still in place.
 */
export const FACEBOOK_SIGN_IN_ENABLED: boolean = false;

export type SocialProviderId = keyof typeof SOCIAL_PROVIDERS;

export function isSocialProviderId(value: string): value is SocialProviderId {
  return Object.hasOwn(SOCIAL_PROVIDERS, value);
}

/**
 * Display name for an account created with Google or Facebook. Listings show
 * the display name, so we start with the first name only (people can change
 * it in their profile). Falls back to the full name, then to "Traveller".
 */
export function socialDisplayName(first: string | undefined, full: string | undefined): string {
  for (const candidate of [first, full?.split(/\s+/)[0], full]) {
    const parsed = displayNameSchema.safeParse(candidate ?? "");
    if (parsed.success) return parsed.data;
  }
  const clipped = displayNameSchema.safeParse((full ?? "").trim().slice(0, 60));
  return clipped.success ? clipped.data : "Traveller";
}

/**
 * Friendly text for the `?error=` code Better Auth adds when a Google or
 * Facebook sign-in (or account link) doesn't go through. Null when there's no error.
 */
export function socialErrorMessage(code: string | null | undefined): string | null {
  if (!code) return null;
  switch (code) {
    case "access_denied":
      return "Sign-in was cancelled. You can try again, or use your email and password.";
    case "account_not_linked":
      return "You already have a PassengerParcel account with that email. Sign in the way you did before (password, Google or Facebook), then connect this one under Dashboard → Account security.";
    case "email_not_found":
      return "We couldn’t get an email address from that account. Allow access to your email when asked, or create an account with your email instead.";
    case "BANNED_USER":
    case "banned":
      return "This account has been suspended. Contact support if you think this is a mistake.";
    case "email_does_not_match":
      return "That account uses a different email address from your PassengerParcel account, so it wasn’t connected.";
    case "account_already_linked_to_different_user":
      return "That account is already connected to a different PassengerParcel account.";
    case "unable_to_link_account":
      return "We couldn’t connect that account. Please try again.";
    default:
      return "Sign-in didn’t go through. Please try again, or use your email and password.";
  }
}
