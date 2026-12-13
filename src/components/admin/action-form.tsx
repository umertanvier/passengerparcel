"use client";

import { useId, useState, type ReactNode } from "react";
import { useAction } from "@/lib/use-action";
import { Button } from "@/components/ui/button";
import type { StaffActionResult } from "@/app/admin/actions";
import { showToast } from "./toaster";

export const fieldClass =
  "w-full rounded-xl border border-input bg-white px-3 py-2 text-sm shadow-xs outline-none placeholder:text-muted-foreground focus-visible:border-sky focus-visible:ring-3 focus-visible:ring-sky/25 aria-invalid:border-destructive";

type Variant = "default" | "outline" | "destructive" | "secondary" | "ghost";

/**
 * A staff action behind a button. Clicking opens a small form asking for a
 * reason (kept in the audit log) plus any extra fields, then runs the action.
 */
export function ActionForm({
  label,
  action,
  variant = "outline",
  submitLabel,
  reasonLabel = "Reason (kept in the audit log)",
  reasonPlaceholder,
  reason = "required",
  description,
  children,
}: {
  label: string;
  action: (fd: FormData) => Promise<StaffActionResult>;
  variant?: Variant;
  submitLabel?: string;
  reasonLabel?: string;
  reasonPlaceholder?: string;
  /** "optional" shows the box without requiring it; "none" hides it. */
  reason?: "required" | "optional" | "none";
  description?: ReactNode;
  children?: ReactNode;
}) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const [result, setResult] = useState<StaffActionResult | null>(null);
  const [pending, start] = useAction((formError) => setResult({ ok: false, formError }));

  const errors = result && !result.ok ? result : null;
  const reasonError = errors?.fieldErrors?.reason ?? errors?.fieldErrors?.note;
  const otherFieldErrors = Object.entries(errors?.fieldErrors ?? {}).filter(
    ([k]) => k !== "reason" && k !== "note",
  );

  if (!open) {
    return (
      <span className="inline-flex flex-col items-start gap-1">
        <Button
          type="button"
          variant={variant}
          size="sm"
          onClick={() => {
            setResult(null);
            setOpen(true);
          }}
        >
          {label}
        </Button>
      </span>
    );
  }

  return (
    <form
      className="w-full space-y-3 rounded-xl border bg-muted/30 p-3 sm:max-w-md"
      // Submitted by hand (not the `action` prop): React resets uncontrolled
      // fields after a form action, which would wipe what staff typed when the
      // server sends back a validation error.
      onSubmit={(e) => {
        e.preventDefault();
        const fd = new FormData(e.currentTarget);
        start(async () => {
          const res = await action(fd);
          setResult(res);
          if (res.ok) {
            setOpen(false);
            if (res.message) showToast(res.message, res.warning ? "warn" : "ok");
          }
        });
      }}
    >
      <p className="text-sm font-medium text-navy">{label}</p>
      {description && <div className="text-sm text-muted-foreground">{description}</div>}
      {children}
      {reason !== "none" && (
        <div className="space-y-1">
          <label htmlFor={`${id}-reason`} className="text-xs font-medium text-navy">
            {reason === "optional" ? reasonLabel.replace(/\)$/, ", optional)") : reasonLabel}
          </label>
          <textarea
            id={`${id}-reason`}
            name="reason"
            rows={2}
            maxLength={500}
            required={reason === "required"}
            minLength={reason === "required" ? 3 : undefined}
            placeholder={reasonPlaceholder}
            aria-invalid={reasonError ? true : undefined}
            className={fieldClass}
          />
          {reasonError && <p className="text-xs text-destructive">{reasonError}</p>}
        </div>
      )}
      {otherFieldErrors.map(([k, v]) => (
        <p key={k} className="text-xs text-destructive">
          {v}
        </p>
      ))}
      {errors?.formError && (
        <p role="alert" className="text-sm text-destructive">
          {errors.formError}
        </p>
      )}
      <div className="flex gap-2">
        <Button
          type="submit"
          size="sm"
          variant={variant === "outline" ? "default" : variant}
          disabled={pending}
        >
          {pending ? "Working…" : (submitLabel ?? label)}
        </Button>
        <Button
          type="button"
          size="sm"
          variant="ghost"
          onClick={() => setOpen(false)}
          disabled={pending}
        >
          Cancel
        </Button>
      </div>
    </form>
  );
}
