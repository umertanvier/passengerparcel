"use client";

import { useEffect, useId, useState, useTransition } from "react";
import { FlagIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { reportListingAction, type ReportResult } from "@/app/listings/[slug]/actions";

const REASONS: [string, string][] = [
  ["prohibited_items", "Prohibited or dangerous items"],
  ["scam_or_fraud", "Scam or fraud"],
  ["fake_or_misleading", "Fake or misleading listing"],
  ["contact_misuse", "Misuse of contact details"],
  ["harassment_or_offensive", "Harassment or offensive content"],
  ["other", "Something else"],
];

const field =
  "w-full rounded-xl border border-input bg-white px-3 py-2 text-sm shadow-xs outline-none focus-visible:border-sky focus-visible:ring-3 focus-visible:ring-sky/25 aria-invalid:border-destructive";

/** "Report this listing": a small form that goes to the moderation team. */
export function ReportListing({ listingId, signedIn }: { listingId: string; signedIn: boolean }) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const [pending, start] = useTransition();
  const [result, setResult] = useState<ReportResult | null>(null);
  const errors = result && !result.ok ? result : null;

  // The "Report this listing" link near the contact box jumps here and opens the form.
  useEffect(() => {
    const onHash = () => {
      if (window.location.hash === "#report") setOpen(true);
    };
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);

  if (result?.ok) {
    return (
      <p
        id="report"
        role="status"
        className="scroll-mt-24 rounded-2xl border bg-white p-4 text-sm text-navy"
      >
        Thanks for telling us. Our team will review it.
        {result.autoHeld && " The listing is hidden while we check."} If someone is in danger,
        contact the local police.
      </p>
    );
  }

  if (!open) {
    return (
      <button
        id="report"
        type="button"
        onClick={() => setOpen(true)}
        className="inline-flex items-center gap-1.5 text-sm text-muted-foreground underline-offset-4 hover:text-navy hover:underline"
      >
        <FlagIcon className="size-4" aria-hidden="true" /> Report this listing
      </button>
    );
  }

  return (
    <form
      id="report"
      aria-labelledby={`${id}-title`}
      className="scroll-mt-24 space-y-4 rounded-2xl border bg-white p-5"
      // Submitted by hand so a validation error doesn't clear what was typed.
      onSubmit={(e) => {
        e.preventDefault();
        const fd = new FormData(e.currentTarget);
        start(async () => {
          setResult(
            await reportListingAction({
              listingId,
              about: String(fd.get("about")),
              reason: String(fd.get("reason") ?? ""),
              details: String(fd.get("details") ?? ""),
              reporterEmail: String(fd.get("email") ?? ""),
            }),
          );
        });
      }}
    >
      <h2 id={`${id}-title`} className="font-semibold text-navy">
        Report this listing
      </h2>
      <fieldset className="space-y-1.5">
        <legend className="text-sm font-medium text-navy">What’s the problem with?</legend>
        <label className="flex items-center gap-2 text-sm">
          <input type="radio" name="about" value="listing" defaultChecked /> This listing
        </label>
        <label className="flex items-center gap-2 text-sm">
          <input type="radio" name="about" value="user" /> The person who posted it
        </label>
      </fieldset>
      <div className="space-y-1">
        <label htmlFor={`${id}-reason`} className="text-sm font-medium text-navy">
          Reason
        </label>
        <select
          id={`${id}-reason`}
          name="reason"
          required
          defaultValue=""
          aria-invalid={errors?.fieldErrors?.reason ? true : undefined}
          className={field}
        >
          <option value="" disabled>
            Choose a reason
          </option>
          {REASONS.map(([v, l]) => (
            <option key={v} value={v}>
              {l}
            </option>
          ))}
        </select>
        {errors?.fieldErrors?.reason && (
          <p className="text-xs text-destructive">{errors.fieldErrors.reason}</p>
        )}
      </div>
      <div className="space-y-1">
        <label htmlFor={`${id}-details`} className="text-sm font-medium text-navy">
          Details{" "}
          <span className="font-normal text-muted-foreground">
            (optional, required for “Something else”)
          </span>
        </label>
        <textarea
          id={`${id}-details`}
          name="details"
          rows={3}
          maxLength={1000}
          aria-invalid={errors?.fieldErrors?.details ? true : undefined}
          className={field}
        />
        {errors?.fieldErrors?.details && (
          <p className="text-xs text-destructive">{errors.fieldErrors.details}</p>
        )}
      </div>
      {!signedIn && (
        <div className="space-y-1">
          <label htmlFor={`${id}-email`} className="text-sm font-medium text-navy">
            Your email{" "}
            <span className="font-normal text-muted-foreground">
              (optional, if you’d like a reply)
            </span>
          </label>
          <input
            id={`${id}-email`}
            name="email"
            type="email"
            autoComplete="email"
            aria-invalid={errors?.fieldErrors?.reporterEmail ? true : undefined}
            className={field}
          />
          {errors?.fieldErrors?.reporterEmail && (
            <p className="text-xs text-destructive">{errors.fieldErrors.reporterEmail}</p>
          )}
        </div>
      )}
      <p className="text-xs text-muted-foreground">
        The person you’re reporting isn’t told who reported them.
      </p>
      {errors?.formError && (
        <p role="alert" className="text-sm text-destructive">
          {errors.formError}
        </p>
      )}
      <div className="flex gap-2">
        <Button type="submit" disabled={pending}>
          {pending ? "Sending…" : "Send report"}
        </Button>
        <Button type="button" variant="ghost" onClick={() => setOpen(false)} disabled={pending}>
          Cancel
        </Button>
      </div>
    </form>
  );
}
