"use client";

import { useState } from "react";
import { useAction } from "@/lib/use-action";
import { BadgeCheckIcon, InfoIcon, LoaderIcon, MessageSquareTextIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { confirmPhoneCodeAction, sendPhoneCodeAction } from "@/app/dashboard/phone-actions";

/**
 * Verifies a phone number by SMS code, inline. Shows a "verified" tick once
 * the number (in any format) matches one the member has already verified.
 */
export function PhoneVerify({
  phone,
  verified,
  onVerified,
  available = true,
}: {
  /** The number as typed. */
  phone: string;
  verified: boolean;
  onVerified: (e164: string) => void;
  /** False when phone verification is switched off (production without Twilio). */
  available?: boolean;
}) {
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [code, setCode] = useState("");
  const [error, setError] = useState<string>();
  const [info, setInfo] = useState<string>();
  const [pending, start] = useAction(setError);

  if (verified) {
    return (
      <p className="flex items-center gap-1.5 text-sm font-medium text-emerald-700">
        <BadgeCheckIcon className="size-4" aria-hidden="true" /> Number verified
      </p>
    );
  }

  if (!available) return <PhoneVerificationUnavailable />;

  const codeSentForThis = sentTo !== null && sentTo === phone;

  function send() {
    setError(undefined);
    setInfo(undefined);
    start(async () => {
      const res = await sendPhoneCodeAction(phone);
      if (!res.ok) return setError(res.error);
      if (res.alreadyVerified) return onVerified(res.phone);
      setSentTo(phone);
      setCode("");
      setInfo("We’ve sent a 6-digit code by text. It expires in 10 minutes.");
    });
  }

  function confirm() {
    setError(undefined);
    start(async () => {
      const res = await confirmPhoneCodeAction(phone, code);
      if (!res.ok) return setError(res.error);
      setSentTo(null);
      onVerified(res.phone);
    });
  }

  return (
    <div className="space-y-3 rounded-xl border border-amber-300 bg-amber-50/70 p-3.5">
      <p className="text-sm text-amber-950">
        To show a number on your listing, prove it’s yours with a code we text to it. This only
        confirms the number receives texts. It isn’t an identity check.
      </p>
      {codeSentForThis ? (
        <div className="flex flex-wrap items-end gap-2">
          <label className="grid gap-1 text-sm font-medium text-navy">
            Code from the text
            <input
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={8}
              value={code}
              onChange={(e) => setCode(e.target.value.replace(/[^\d]/g, ""))}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  if (code.length >= 4) confirm();
                }
              }}
              className="h-10 w-36 rounded-lg border border-input bg-white px-3 text-base tracking-[0.3em] outline-none focus-visible:border-sky focus-visible:ring-3 focus-visible:ring-sky/25"
            />
          </label>
          <Button
            type="button"
            onClick={confirm}
            disabled={pending || code.length < 4}
            className="h-10 rounded-lg"
          >
            {pending && <LoaderIcon className="size-4 animate-spin" aria-hidden="true" />}
            Verify
          </Button>
          <Button
            type="button"
            variant="ghost"
            onClick={send}
            disabled={pending}
            className="h-10 rounded-lg"
          >
            Send a new code
          </Button>
        </div>
      ) : (
        <Button
          type="button"
          variant="outline"
          onClick={send}
          disabled={pending || phone.trim().length < 6}
          className="h-10 rounded-lg bg-white"
        >
          {pending ? (
            <LoaderIcon className="size-4 animate-spin" aria-hidden="true" />
          ) : (
            <MessageSquareTextIcon className="size-4" aria-hidden="true" />
          )}
          Text me a code
        </Button>
      )}
      <div aria-live="polite">
        {error && <p className="text-sm font-medium text-destructive">{error}</p>}
        {!error && info && codeSentForThis && <p className="text-sm text-amber-950">{info}</p>}
      </div>
    </div>
  );
}

/** Shown instead of the verify controls while phone verification is switched off. */
export function PhoneVerificationUnavailable() {
  return (
    <p className="flex gap-2 rounded-xl border bg-muted/40 p-3.5 text-sm text-muted-foreground">
      <InfoIcon className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
      <span>
        Phone verification isn’t available yet, so new WhatsApp and phone numbers can’t be added to
        listings for now. Use email or in-app messages instead.
      </span>
    </p>
  );
}
