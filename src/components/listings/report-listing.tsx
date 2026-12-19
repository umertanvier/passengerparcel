"use client";

import { useEffect, useId, useState } from "react";
import { useAction } from "@/lib/use-action";
import { CircleCheckIcon, FlagIcon, ShieldIcon } from "lucide-react";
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
export function ReportListing({
  listingId,
  signedIn,
  noun = "listing",
}: {
  listingId: string;
  signedIn: boolean;
  /** What the page is: "listing" or "request". */
  noun?: "listing" | "request";
}) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const [result, setResult] = useState<ReportResult | null>(null);
  const [pending, start] = useAction((formError) => setResult({ ok: false, formError }));
  const errors = result && !result.ok ? result : null;

  // The "Report this listing" link near the contact box jumps here and opens the form.
  useEffect(() => {
    const onHash = () => {
      if (window.location.hash === "#report") setOpen(true);
    };
    // Clicking the link again when the address already ends in #report doesn't
    // fire hashchange, so listen for the click as well.
    const onClick = (e: MouseEvent) => {
      if ((e.target as Element | null)?.closest?.('a[href="#report"]')) setOpen(true);
    };
    onHash();
    window.addEventListener("hashchange", onHash);
    document.addEventListener("click", onClick);
    return () => {
      window.removeEventListener("hashchange", onHash);
      document.removeEventListener("click", onClick);
    };
  }, []);

  if (result?.ok) {
    return (
      <div
        id="report"
        role="status"
        className="flex scroll-mt-24 gap-4 rounded-3xl border border-emerald-200 bg-emerald-50/70 p-5 text-sm leading-6 text-emerald-950 sm:p-6"
      >
        <CircleCheckIcon className="mt-0.5 size-5 shrink-0 text-emerald-600" aria-hidden="true" />
        <p>
          Thanks for telling us. Our team will review it.
          {result.autoHeld && ` The ${noun} is hidden while we check.`} If someone is in danger,
          contact the local police.
        </p>
      </div>
    );
  }

  if (!open) {
    return (
      <section
        id="report"
        aria-labelledby={`${id}-prompt`}
        className="flex scroll-mt-24 flex-col gap-4 rounded-3xl border bg-linear-to-br from-muted/60 to-white p-5 sm:flex-row sm:items-center sm:p-6"
      >
        <span className="inline-flex size-11 shrink-0 items-center justify-center rounded-2xl bg-white text-navy shadow-xs ring-1 ring-border">
          <ShieldIcon className="size-5" aria-hidden="true" />
        </span>
        <div className="min-w-0 flex-1">
          <h2 id={`${id}-prompt`} className="font-semibold text-navy">
            Something not right?
          </h2>
          <p className="mt-0.5 text-sm leading-6 text-muted-foreground">
            Tell our team about scams, banned items or misleading details. Reports are confidential.
          </p>
        </div>
        <Button
          type="button"
          variant="outline"
          onClick={() => setOpen(true)}
          className="shrink-0 rounded-full transition-colors hover:border-red-200 hover:bg-red-50 hover:text-red-700"
        >
          <FlagIcon className="size-4" aria-hidden="true" /> Report this {noun}
        </Button>
      </section>
    );
  }

  return (
    <form
      id="report"
      aria-labelledby={`${id}-title`}
      className="scroll-mt-24 space-y-5 rounded-3xl border bg-white p-5 shadow-sm sm:p-7"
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
      <div className="flex items-center gap-3">
        <span className="inline-flex size-10 items-center justify-center rounded-xl bg-red-50 text-red-600">
          <FlagIcon className="size-4" aria-hidden="true" />
        </span>
        <div>
          <h2 id={`${id}-title`} className="font-semibold text-navy">
            Report this {noun}
          </h2>
          <p className="text-xs text-muted-foreground">
            The person you’re reporting isn’t told who reported them.
          </p>
        </div>
      </div>
      <fieldset className="space-y-2">
        <legend className="mb-2 text-sm font-medium text-navy">What’s the problem with?</legend>
        <div className="grid gap-2 sm:grid-cols-2">
          {[
            ["listing", `This ${noun}`],
            ["user", "The person who posted it"],
          ].map(([value, label]) => (
            <label
              key={value}
              className="flex cursor-pointer items-center gap-3 rounded-xl border bg-white px-4 py-3 text-sm transition-colors hover:border-sky/40 has-checked:border-sky has-checked:bg-sky-mist has-checked:font-medium has-checked:text-navy"
            >
              <input
                type="radio"
                name="about"
                value={value}
                defaultChecked={value === "listing"}
                className="accent-navy"
              />
              {label}
            </label>
          ))}
        </div>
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
              {v === "fake_or_misleading" ? `Fake or misleading ${noun}` : l}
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
      {errors?.formError && (
        <p role="alert" className="text-sm text-destructive">
          {errors.formError}
        </p>
      )}
      <div className="flex flex-wrap gap-2 border-t pt-5">
        <Button type="submit" disabled={pending} className="rounded-full px-5">
          {pending ? "Sending…" : "Send report"}
        </Button>
        <Button
          type="button"
          variant="ghost"
          onClick={() => setOpen(false)}
          disabled={pending}
          className="rounded-full"
        >
          Cancel
        </Button>
      </div>
    </form>
  );
}
