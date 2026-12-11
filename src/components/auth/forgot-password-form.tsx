"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { FormAlert, FormField } from "@/components/forms/form-field";
import { authClient, authErrorMessage } from "@/lib/auth-client";
import { emailSchema } from "@/lib/validation/auth";
import { Turnstile, captchaHeaders } from "./turnstile";

export function ForgotPasswordForm() {
  const [error, setError] = useState<string | null>(null);
  const [fieldError, setFieldError] = useState<string | undefined>();
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [captcha, setCaptcha] = useState<string | null>(null);
  const [captchaReset, setCaptchaReset] = useState(0);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    const parsed = emailSchema.safeParse(new FormData(event.currentTarget).get("email"));
    if (!parsed.success) {
      setFieldError(parsed.error.issues[0]?.message);
      return;
    }
    setFieldError(undefined);
    setPending(true);
    const { error } = await authClient.requestPasswordReset({
      email: parsed.data,
      redirectTo: "/reset-password",
      fetchOptions: { headers: captchaHeaders(captcha) },
    });
    setPending(false);
    setCaptchaReset((n) => n + 1);
    if (error) setError(authErrorMessage(error));
    else setSentTo(parsed.data);
  }

  if (sentTo) {
    return (
      <div className="space-y-5">
        <FormAlert tone="success">
          If an account exists for <strong>{sentTo}</strong>, we’ve sent a link to reset your
          password. It expires in 1 hour.
        </FormAlert>
        <Link
          href="/sign-in"
          className="text-sm font-semibold text-navy underline underline-offset-4"
        >
          Back to sign in
        </Link>
      </div>
    );
  }

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-5">
      {error && <FormAlert>{error}</FormAlert>}
      <FormField
        label="Email"
        name="email"
        type="email"
        autoComplete="email"
        error={fieldError}
        required
      />
      <Turnstile onToken={setCaptcha} resetKey={captchaReset} />
      <Button type="submit" size="lg" className="h-11 w-full text-base" disabled={pending}>
        {pending ? "Sending…" : "Send reset link"}
      </Button>
      <p className="text-center text-sm text-muted-foreground">
        Remembered it?{" "}
        <Link
          href="/sign-in"
          className="font-semibold text-navy underline-offset-4 hover:underline"
        >
          Sign in
        </Link>
      </p>
    </form>
  );
}
