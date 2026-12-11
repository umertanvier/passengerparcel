"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { authClient, authErrorMessage } from "@/lib/auth-client";

/** Sends a fresh email-confirmation link to the signed-in person. */
export function ResendConfirmation({ email }: { email: string }) {
  const [state, setState] = useState<"idle" | "sending" | "sent">("idle");
  const [error, setError] = useState<string | null>(null);

  async function send() {
    setError(null);
    setState("sending");
    const { error } = await authClient.sendVerificationEmail({ email, callbackURL: "/dashboard" });
    if (error) {
      setState("idle");
      setError(authErrorMessage(error));
      return;
    }
    setState("sent");
  }

  return (
    <span className="inline-flex flex-wrap items-center gap-2" aria-live="polite">
      {state === "sent" ? (
        <span className="text-xs text-emerald-700">Sent. Check your inbox.</span>
      ) : (
        <Button
          variant="outline"
          size="sm"
          className="h-8 px-3"
          onClick={send}
          disabled={state === "sending"}
        >
          {state === "sending" ? "Sending…" : "Resend link"}
        </Button>
      )}
      {error && <span className="text-xs text-destructive">{error}</span>}
    </span>
  );
}
