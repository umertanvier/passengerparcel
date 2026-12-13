"use client";

import { useId, useState, type ReactNode } from "react";
import { useAction } from "@/lib/use-action";
import { Button } from "@/components/ui/button";
import type { SaveResult } from "@/app/admin/help/actions";
import {
  EMERGENCY_SERVICES,
  LINK_CATEGORIES,
  LINK_CATEGORY_LABELS,
  SERVICE_LABELS,
} from "@/lib/help";
import { fieldClass } from "./action-form";
import { showToast } from "./toaster";

type Country = { code: string; name: string };

export type NumberValues = {
  countryCode: string;
  number: string;
  services: string[];
  label: string | null;
  notes: string | null;
  sourceName: string;
  sourceUrl: string;
  sortOrder: number;
  status: "draft" | "published";
};

export type LinkValues = {
  countryCode: string | null;
  category: string;
  title: string;
  url: string;
  description: string | null;
  sortOrder: number;
  status: "draft" | "published";
};

type Props = {
  buttonLabel: string;
  buttonVariant?: "default" | "outline" | "ghost";
  countries: Country[];
  action: (fd: FormData) => Promise<SaveResult>;
} & (
  | { kind: "number"; initial?: NumberValues; defaultCountry?: string }
  | { kind: "link"; initial?: LinkValues; defaultCountry?: string }
);

function Field({
  fid,
  name,
  label,
  hint,
  error,
  children,
}: {
  fid: string;
  name: string;
  label: string;
  hint?: string;
  error?: string;
  children: ReactNode;
}) {
  return (
    <div className="space-y-1">
      <label htmlFor={`${fid}-${name}`} className="text-xs font-medium text-navy">
        {label}
      </label>
      {children}
      {hint && !error && <p className="text-xs text-muted-foreground">{hint}</p>}
      {error && <p className="text-xs text-destructive">{error}</p>}
    </div>
  );
}

/** Add or edit an emergency number or an official link. */
export function HelpEntryForm(props: Props) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const [result, setResult] = useState<SaveResult | null>(null);
  const [pending, start] = useAction((formError) => setResult({ ok: false, formError }));
  const errors = result && !result.ok ? result : null;
  const err = (k: string) => errors?.fieldErrors?.[k];
  const published = props.initial?.status === "published";

  if (!open) {
    return (
      <Button
        type="button"
        size="sm"
        variant={props.buttonVariant ?? "outline"}
        onClick={() => {
          setResult(null);
          setOpen(true);
        }}
      >
        {props.buttonLabel}
      </Button>
    );
  }

  const inputProps = (name: string) => ({
    id: `${id}-${name}`,
    name,
    "aria-invalid": err(name) ? true : undefined,
    className: fieldClass,
  });

  const country = props.initial?.countryCode ?? props.defaultCountry ?? "";

  return (
    <form
      className="w-full space-y-3 rounded-2xl border bg-muted/30 p-4"
      onSubmit={(e) => {
        e.preventDefault();
        const fd = new FormData(e.currentTarget);
        start(async () => {
          const res = await props.action(fd);
          setResult(res);
          if (res.ok) {
            setOpen(false);
            showToast(res.message);
          }
        });
      }}
    >
      <p className="text-sm font-medium text-navy">{props.buttonLabel}</p>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field fid={id} error={err("countryCode")} name="countryCode" label="Country">
          <select
            {...inputProps("countryCode")}
            defaultValue={country}
            required={props.kind === "number"}
          >
            <option value="">
              {props.kind === "number" ? "Choose a country" : "Worldwide (all countries)"}
            </option>
            {props.countries.map((c) => (
              <option key={c.code} value={c.code}>
                {c.name}
              </option>
            ))}
          </select>
        </Field>
        {props.kind === "number" ? (
          <Field
            fid={id}
            error={err("number")}
            name="number"
            label="Number, as dialled locally"
            hint="e.g. 112 or 1 800 463 4393"
          >
            <input
              {...inputProps("number")}
              defaultValue={props.initial?.number}
              required
              inputMode="tel"
            />
          </Field>
        ) : (
          <Field fid={id} error={err("category")} name="category" label="Category">
            <select
              {...inputProps("category")}
              defaultValue={props.initial?.category ?? ""}
              required
            >
              <option value="" disabled>
                Choose a category
              </option>
              {LINK_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {LINK_CATEGORY_LABELS[c]}
                </option>
              ))}
            </select>
          </Field>
        )}
      </div>

      {props.kind === "number" ? (
        <>
          <fieldset className="space-y-1">
            <legend className="text-xs font-medium text-navy">Services this number reaches</legend>
            <div className="flex flex-wrap gap-x-4 gap-y-1">
              {EMERGENCY_SERVICES.map((s) => (
                <label key={s} className="flex items-center gap-1.5 text-sm">
                  <input
                    type="checkbox"
                    name="services"
                    value={s}
                    defaultChecked={props.initial?.services.includes(s)}
                  />
                  {SERVICE_LABELS[s]}
                </label>
              ))}
            </div>
            {err("services") && <p className="text-xs text-destructive">{err("services")}</p>}
          </fieldset>
          <Field
            fid={id}
            error={err("label")}
            name="label"
            label="Short note (optional)"
            hint="e.g. England only, or Works the same as 999"
          >
            <input
              {...inputProps("label")}
              defaultValue={props.initial?.label ?? ""}
              maxLength={120}
            />
          </Field>
          <Field
            fid={id}
            error={err("notes")}
            name="notes"
            label="Important warning (optional)"
            hint="Shown highlighted, e.g. limited ambulance service"
          >
            <textarea
              {...inputProps("notes")}
              rows={2}
              defaultValue={props.initial?.notes ?? ""}
              maxLength={400}
            />
          </Field>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field
              fid={id}
              error={err("sourceName")}
              name="sourceName"
              label="Official source name"
            >
              <input
                {...inputProps("sourceName")}
                defaultValue={props.initial?.sourceName}
                required
              />
            </Field>
            <Field fid={id} error={err("sourceUrl")} name="sourceUrl" label="Source link (https)">
              <input
                {...inputProps("sourceUrl")}
                type="url"
                defaultValue={props.initial?.sourceUrl}
                required
              />
            </Field>
          </div>
        </>
      ) : (
        <>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field fid={id} error={err("title")} name="title" label="Title">
              <input
                {...inputProps("title")}
                defaultValue={props.initial?.title}
                required
                maxLength={120}
              />
            </Field>
            <Field fid={id} error={err("url")} name="url" label="Official link (https)">
              <input {...inputProps("url")} type="url" defaultValue={props.initial?.url} required />
            </Field>
          </div>
          <Field
            fid={id}
            error={err("description")}
            name="description"
            label="Description (optional)"
          >
            <input
              {...inputProps("description")}
              defaultValue={props.initial?.description ?? ""}
              maxLength={300}
            />
          </Field>
        </>
      )}

      <Field fid={id} error={err("sortOrder")} name="sortOrder" label="Order (lower shows first)">
        <input
          {...inputProps("sortOrder")}
          type="number"
          min={0}
          max={999}
          defaultValue={props.initial?.sortOrder ?? 0}
          className={`${fieldClass} sm:max-w-28`}
        />
      </Field>

      <div className="space-y-1 rounded-xl border border-sky/30 bg-white p-3">
        <label className="flex items-start gap-2 text-sm text-navy">
          <input type="checkbox" name="checked" className="mt-1" defaultChecked={false} />
          <span>
            I’ve checked this against the official source today.{" "}
            <span className="text-muted-foreground">
              {published
                ? "Required to save changes to a published entry."
                : "Tick to publish it now; leave it unticked to save a draft."}
            </span>
          </span>
        </label>
        {err("checked") && <p className="text-xs text-destructive">{err("checked")}</p>}
      </div>

      {errors?.formError && (
        <p role="alert" className="text-sm text-destructive">
          {errors.formError}
        </p>
      )}
      <div className="flex gap-2">
        <Button type="submit" size="sm" disabled={pending}>
          {pending ? "Saving…" : "Save"}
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
