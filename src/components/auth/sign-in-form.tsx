"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState, type FormEvent, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { FormAlert, FormField, fieldErrors } from "@/components/forms/form-field";
import { authClient, authErrorMessage } from "@/lib/auth-client";
import { safeRedirectPath, signInSchema } from "@/lib/validation/auth";
import { Turnstile, captchaHeaders } from "./turnstile";

/** `alternatives` (e.g. Google/Facebook buttons) render below the Sign in button. */
export function SignInForm({ alternatives }: { alternatives?: ReactNode }) {
  const router = useRouter();
  const params = useSearchParams();
  const next = safeRedirectPath(params.get("next"));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [captcha, setCaptcha] = useState<string | null>(null);
  const [captchaReset, setCaptchaReset] = useState(0);
  const reset = params.get("reset") === "1";
  const deleted = params.get("deleted") === "1";
  // A confirmation link that no longer works leads to /dashboard?…&error=…, and
  // from there (signed out) to here.
  const deadLink = /^\/dashboard\?.*\berror=/.test(next);
  const destination = deadLink ? "/dashboard" : next;

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError(null);
    const data = new FormData(event.currentTarget);
    const parsed = signInSchema.safeParse({
      email: data.get("email"),
      password: data.get("password"),
    });
    if (!parsed.success) {
      setErrors(fieldErrors(parsed.error.issues));
      return;
    }
    setErrors({});
    setPending(true);
    const { error } = await authClient.signIn.email({
      ...parsed.data,
      callbackURL: destination,
      fetchOptions: { headers: captchaHeaders(captcha) },
    });
    setPending(false);
    setCaptchaReset((n) => n + 1);
    if (error) {
      if (error.code === "EMAIL_NOT_VERIFIED") {
        router.push(`/verify-email?email=${encodeURIComponent(parsed.data.email)}&resent=1`);
        return;
      }
      setFormError(authErrorMessage(error));
      return;
    }
    router.push(destination);
    router.refresh();
  }

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-5">
      {reset && (
        <FormAlert tone="success">Your password has been changed. Please sign in.</FormAlert>
      )}
      {deadLink && (
        <FormAlert>
          That confirmation link has expired or has already been used. Sign in below. If your email
          still needs confirming, we’ll send you a new link.
        </FormAlert>
      )}
      {deleted && <FormAlert tone="success">Your account has been deleted.</FormAlert>}
      {formError && <FormAlert>{formError}</FormAlert>}
      <FormField
        label="Email"
        name="email"
        type="email"
        autoComplete="email"
        error={errors.email}
        required
      />
      <FormField
        label="Password"
        name="password"
        type="password"
        autoComplete="current-password"
        error={errors.password}
        labelAside={
          <Link
            href="/forgot-password"
            className="text-xs font-medium text-navy underline-offset-4 hover:underline"
          >
            Forgot password?
          </Link>
        }
        required
      />
      <Turnstile onToken={setCaptcha} resetKey={captchaReset} />
      <Button type="submit" size="lg" className="h-11 w-full text-base" disabled={pending}>
        {pending ? "Signing in…" : "Sign in"}
      </Button>
      {alternatives}
      <p className="text-center text-sm text-muted-foreground">
        New here?{" "}
        <Link
          href="/register"
          className="font-semibold text-navy underline-offset-4 hover:underline"
        >
          Create an account
        </Link>
      </p>
    </form>
  );
}
