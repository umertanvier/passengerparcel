"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { FormAlert } from "@/components/forms/form-field";
import { authClient, authErrorMessage } from "@/lib/auth-client";
import { safeRedirectPath } from "@/lib/validation/auth";
import { SOCIAL_PROVIDERS, socialErrorMessage, type SocialProviderId } from "@/lib/social-sign-in";

const ALL_PROVIDERS = Object.keys(SOCIAL_PROVIDERS) as SocialProviderId[];

/**
 * "Continue with Google / Facebook" buttons. One click signs in, or creates
 * an account if there isn't one yet.
 *
 * On the live site only providers with keys are shown. Outside production
 * (`showUnconfigured`) both always appear, so the layout is visible while
 * building. Clicking one without keys explains how to switch it on.
 */
export function SocialSignIn({
  providers,
  showUnconfigured = false,
  errorPage,
}: {
  /** Providers whose keys are set. */
  providers: SocialProviderId[];
  showUnconfigured?: boolean;
  /** The page to come back to if something goes wrong, e.g. "/sign-in". */
  errorPage: string;
}) {
  const params = useSearchParams();
  const [pending, setPending] = useState<SocialProviderId | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const callbackURL = safeRedirectPath(params.get("next"));
  const shown = showUnconfigured ? ALL_PROVIDERS : providers;

  if (shown.length === 0) return null;

  async function start(provider: SocialProviderId) {
    setError(null);
    setNotice(null);
    if (!providers.includes(provider)) {
      const label = SOCIAL_PROVIDERS[provider].label;
      setNotice(
        `${label} sign-in isn’t switched on yet. Add your ${label} keys to .env.local and restart the server (see docs/SOCIAL-SIGN-IN.md). This button is hidden on the live site until then.`,
      );
      return;
    }
    setPending(provider);
    // On success the browser leaves for Google/Facebook, so `pending` stays set.
    const { error } = await authClient.signIn.social({
      provider,
      callbackURL,
      newUserCallbackURL: "/dashboard?welcome=1",
      errorCallbackURL: errorPage,
    });
    if (error) {
      setPending(null);
      setError(authErrorMessage(error));
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-3 text-xs text-muted-foreground" aria-hidden="true">
        <span className="h-px flex-1 bg-border" />
        or
        <span className="h-px flex-1 bg-border" />
      </div>
      {error && <FormAlert>{error}</FormAlert>}
      {notice && <FormAlert tone="info">{notice}</FormAlert>}
      <div className="grid gap-3">
        {shown.map((id) => (
          <Button
            key={id}
            type="button"
            variant="outline"
            size="lg"
            className="h-11 w-full gap-3 text-base"
            onClick={() => start(id)}
            disabled={pending !== null}
          >
            {id === "google" ? <GoogleMark /> : <FacebookMark />}
            {pending === id
              ? `Opening ${SOCIAL_PROVIDERS[id].label}…`
              : `Continue with ${SOCIAL_PROVIDERS[id].label}`}
          </Button>
        ))}
      </div>
      <p className="text-center text-xs leading-5 text-muted-foreground">
        If you’re new, this creates your account. By continuing you agree to the{" "}
        <Link href="/legal/terms" className="font-medium text-navy underline underline-offset-4">
          Terms and Conditions
        </Link>{" "}
        and confirm you’ve read the{" "}
        <Link href="/legal/privacy" className="font-medium text-navy underline underline-offset-4">
          Privacy Policy
        </Link>
        . We never post anything to your Google or Facebook account.
      </p>
    </div>
  );
}

/**
 * Shows why a Google/Facebook sign-in didn't go through (`?error=` from the
 * provider round trip). Kept at the top of the page so it's seen first,
 * even though the buttons sit below the form.
 */
export function SocialSignInError() {
  const message = socialErrorMessage(useSearchParams().get("error"));
  return message ? <FormAlert>{message}</FormAlert> : null;
}

function GoogleMark() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className="size-5">
      <path
        fill="#4285F4"
        d="M23.52 12.27c0-.85-.08-1.67-.22-2.45H12v4.64h6.47a5.53 5.53 0 0 1-2.4 3.63v3h3.88c2.27-2.09 3.57-5.17 3.57-8.82Z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.96-1.07 7.95-2.91l-3.88-3.01c-1.08.72-2.45 1.15-4.07 1.15-3.13 0-5.78-2.11-6.73-4.95H1.26v3.11A12 12 0 0 0 12 24Z"
      />
      <path
        fill="#FBBC05"
        d="M5.27 14.28A7.2 7.2 0 0 1 4.89 12c0-.79.14-1.56.38-2.28V6.61H1.26A12 12 0 0 0 0 12c0 1.94.46 3.77 1.26 5.39l4.01-3.11Z"
      />
      <path
        fill="#EA4335"
        d="M12 4.77c1.76 0 3.35.61 4.6 1.8l3.44-3.44A11.5 11.5 0 0 0 12 0 12 12 0 0 0 1.26 6.61l4.01 3.11C6.22 6.88 8.87 4.77 12 4.77Z"
      />
    </svg>
  );
}

function FacebookMark() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className="size-5">
      <path
        fill="#1877F2"
        d="M24 12a12 12 0 1 0-13.88 11.85v-8.38H7.08V12h3.04V9.36c0-3.01 1.79-4.67 4.53-4.67 1.31 0 2.68.23 2.68.23v2.95h-1.51c-1.49 0-1.95.93-1.95 1.87V12h3.33l-.53 3.47h-2.8v8.38A12 12 0 0 0 24 12Z"
      />
    </svg>
  );
}
