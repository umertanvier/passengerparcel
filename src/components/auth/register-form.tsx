"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { FormAlert, FormField, fieldErrors } from "@/components/forms/form-field";
import { authClient, authErrorMessage } from "@/lib/auth-client";
import { PASSWORD_MIN, registerSchema } from "@/lib/validation/auth";
import { Turnstile, captchaHeaders } from "./turnstile";

/** `alternatives` (e.g. Google/Facebook buttons) render below the Create account button. */
export function RegisterForm({ alternatives }: { alternatives?: ReactNode }) {
  const router = useRouter();
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [captcha, setCaptcha] = useState<string | null>(null);
  const [captchaReset, setCaptchaReset] = useState(0);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError(null);
    const data = new FormData(event.currentTarget);
    const parsed = registerSchema.safeParse({
      name: data.get("name"),
      email: data.get("email"),
      password: data.get("password"),
      acceptTerms: data.get("acceptTerms") === "on",
    });
    if (!parsed.success) {
      setErrors(fieldErrors(parsed.error.issues));
      return;
    }
    setErrors({});
    setPending(true);
    const { error } = await authClient.signUp.email({
      name: parsed.data.name,
      email: parsed.data.email,
      password: parsed.data.password,
      callbackURL: "/dashboard?welcome=1",
      fetchOptions: { headers: captchaHeaders(captcha) },
    });
    setPending(false);
    setCaptchaReset((n) => n + 1);
    if (error) {
      setFormError(authErrorMessage(error));
      return;
    }
    router.push(`/verify-email?email=${encodeURIComponent(parsed.data.email)}`);
  }

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-5">
      {formError && <FormAlert>{formError}</FormAlert>}
      <FormField
        label="Display name"
        name="name"
        autoComplete="nickname"
        hint="Shown on your listings. You don’t need to use your full name."
        error={errors.name}
        required
      />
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
        autoComplete="new-password"
        hint={`At least ${PASSWORD_MIN} characters. A short phrase is easy to remember.`}
        error={errors.password}
        required
      />
      <div className="space-y-1.5">
        <label className="flex items-start gap-3 text-sm leading-6 text-muted-foreground">
          <input
            type="checkbox"
            name="acceptTerms"
            aria-invalid={errors.acceptTerms ? true : undefined}
            className="mt-1 size-4 shrink-0 accent-[var(--navy)]"
          />
          <span>
            I agree to the{" "}
            <Link
              href="/legal/terms"
              className="font-medium text-navy underline underline-offset-4"
            >
              Terms and Conditions
            </Link>{" "}
            and have read the{" "}
            <Link
              href="/legal/privacy"
              className="font-medium text-navy underline underline-offset-4"
            >
              Privacy Policy
            </Link>
            .
          </span>
        </label>
        {errors.acceptTerms && (
          <p className="text-xs font-medium text-destructive">{errors.acceptTerms}</p>
        )}
      </div>
      <Turnstile onToken={setCaptcha} resetKey={captchaReset} />
      <Button type="submit" size="lg" className="h-11 w-full text-base" disabled={pending}>
        {pending ? "Creating account…" : "Create account"}
      </Button>
      {alternatives}
      <p className="text-center text-sm text-muted-foreground">
        Already have an account?{" "}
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
