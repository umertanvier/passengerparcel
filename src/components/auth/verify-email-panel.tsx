"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { MailCheckIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { FormAlert } from "@/components/forms/form-field";
import { authClient, authErrorMessage } from "@/lib/auth-client";
import { emailSchema } from "@/lib/validation/auth";

export function VerifyEmailPanel({ devMailbox }: { devMailbox: boolean }) {
  const params = useSearchParams();
  const parsedEmail = emailSchema.safeParse(params.get("email") ?? "");
  const email = parsedEmail.success ? parsedEmail.data : null;
  const linkError = params.get("error");
  const [status, setStatus] = useState<{ tone: "success" | "error"; text: string } | null>(
    params.get("resent") === "1"
      ? { tone: "success", text: "Your email isn’t confirmed yet, so we’ve sent you a new link." }
      : null,
  );
  const [pending, setPending] = useState(false);

  async function resend() {
    if (!email) return;
    setPending(true);
    const { error } = await authClient.sendVerificationEmail({
      email,
      callbackURL: "/dashboard?welcome=1",
    });
    setPending(false);
    setStatus(
      error
        ? { tone: "error", text: authErrorMessage(error) }
        : { tone: "success", text: "A new confirmation link is on its way." },
    );
  }

  return (
    <div className="space-y-6">
      <div className="inline-flex size-14 items-center justify-center rounded-2xl bg-sky-mist text-navy">
        <MailCheckIcon className="size-6" aria-hidden="true" />
      </div>
      <div>
        <h1 className="text-3xl font-bold text-navy">Check your inbox</h1>
        <p className="mt-2 text-muted-foreground">
          {email ? (
            <>
              We’ve sent a confirmation link to <strong className="text-navy">{email}</strong>.
            </>
          ) : (
            "We’ve sent you a confirmation link."
          )}{" "}
          Open it to activate your account. The link expires in 1 hour.
        </p>
      </div>
      {linkError && (
        <FormAlert>That link is invalid or has expired. Request a new one below.</FormAlert>
      )}
      {status && <FormAlert tone={status.tone}>{status.text}</FormAlert>}
      {devMailbox && (
        <FormAlert tone="info">
          Development mode: emails aren’t really sent. Open the{" "}
          <Link href="/dev/mailbox" className="font-semibold underline underline-offset-4">
            dev mailbox
          </Link>{" "}
          to find the link.
        </FormAlert>
      )}
      <div className="flex flex-wrap gap-3">
        {email && (
          <Button
            variant="outline"
            size="lg"
            className="h-11 px-5"
            onClick={resend}
            disabled={pending}
          >
            {pending ? "Sending…" : "Resend link"}
          </Button>
        )}
        <Link
          href="/sign-in"
          className="inline-flex h-11 items-center px-2 text-sm font-semibold text-navy underline-offset-4 hover:underline"
        >
          Back to sign in
        </Link>
      </div>
      <p className="text-sm text-muted-foreground">
        Can’t find it? Check your spam folder, or make sure you typed your email correctly.
      </p>
    </div>
  );
}
