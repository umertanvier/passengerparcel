"use client";

import { useId, useState } from "react";
import { useAction } from "@/lib/use-action";
import { RefreshCcwIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { reportOutdatedAction, type FeedbackResult } from "@/app/help/actions";

const field =
  "w-full rounded-xl border border-input bg-white px-3 py-2 text-sm shadow-xs outline-none focus-visible:border-sky focus-visible:ring-3 focus-visible:ring-sky/25 aria-invalid:border-destructive";

type Target =
  { targetType: "country"; countryCode: string } | { targetType: "article"; targetId: string };

/**
 * "Report outdated information" (spec §9.2). Visitors can point at one entry on
 * the page (a number or link) or at the page in general.
 */
export function ReportOutdated({
  page,
  entries = [],
  signedIn,
}: {
  page: Target;
  /** value: "emergency_number:<id>" or "link:<id>" */
  entries?: { value: string; label: string }[];
  signedIn: boolean;
}) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const [result, setResult] = useState<FeedbackResult | null>(null);
  const [pending, start] = useAction((formError) => setResult({ ok: false, formError }));
  const errors = result && !result.ok ? result : null;

  if (result?.ok) {
    return (
      <p role="status" className="rounded-2xl border bg-white p-4 text-sm text-navy">
        Thank you. Our team will check it against the official source.
      </p>
    );
  }

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="inline-flex items-center gap-1.5 text-sm font-medium text-navy underline-offset-4 hover:underline"
      >
        <RefreshCcwIcon className="size-4" aria-hidden="true" /> Report outdated information
      </button>
    );
  }

  return (
    <form
      aria-labelledby={`${id}-title`}
      className="space-y-4 rounded-2xl border bg-white p-5"
      onSubmit={(e) => {
        e.preventDefault();
        const fd = new FormData(e.currentTarget);
        const about = String(fd.get("about") ?? "page");
        const [type, entryId] = about.split(":");
        start(async () => {
          setResult(
            await reportOutdatedAction({
              ...(about === "page"
                ? page
                : { targetType: type as "emergency_number" | "link", targetId: entryId }),
              message: String(fd.get("message") ?? ""),
              reporterEmail: String(fd.get("email") ?? ""),
            }),
          );
        });
      }}
    >
      <h2 id={`${id}-title`} className="font-semibold text-navy">
        Report outdated information
      </h2>
      {entries.length > 0 && (
        <div className="space-y-1">
          <label htmlFor={`${id}-about`} className="text-sm font-medium text-navy">
            What’s wrong?
          </label>
          <select id={`${id}-about`} name="about" defaultValue="page" className={field}>
            <option value="page">Something on this page</option>
            {entries.map((e) => (
              <option key={e.value} value={e.value}>
                {e.label}
              </option>
            ))}
          </select>
        </div>
      )}
      <div className="space-y-1">
        <label htmlFor={`${id}-message`} className="text-sm font-medium text-navy">
          Details
        </label>
        <textarea
          id={`${id}-message`}
          name="message"
          rows={3}
          maxLength={1000}
          required
          placeholder="e.g. This number has changed. The official page now says…"
          aria-invalid={errors?.fieldErrors?.message ? true : undefined}
          className={field}
        />
        {errors?.fieldErrors?.message && (
          <p className="text-xs text-destructive">{errors.fieldErrors.message}</p>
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
      <div className="flex gap-2">
        <Button type="submit" disabled={pending}>
          {pending ? "Sending…" : "Send"}
        </Button>
        <Button type="button" variant="ghost" onClick={() => setOpen(false)} disabled={pending}>
          Cancel
        </Button>
      </div>
    </form>
  );
}
