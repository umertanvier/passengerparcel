"use client";

import { useState } from "react";
import { useAction } from "@/lib/use-action";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { BellIcon, BellOffIcon, LoaderIcon } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import { PlaceInput } from "@/components/search/place-input";
import {
  deleteSavedSearchAction,
  setAlertPausedAction,
  updateSavedSearchAction,
} from "@/app/dashboard/alerts/actions";
import type { SavedFilters } from "@/db/schema";
import { cn } from "@/lib/utils";

export type AlertCardData = {
  id: string;
  name: string;
  /** Luggage space listings or parcel requests. */
  kind: "space" | "request";
  filters: SavedFilters;
  flexDays: number;
  frequency: "instant" | "daily";
  alertsPaused: boolean;
  description: string;
  resultsHref: string;
  matches: number;
  lastMatchLabel: string | null;
  datesPassed: boolean;
};

const inputClass =
  "h-10 w-full rounded-xl border border-input bg-white px-3 text-[15px] outline-none focus-visible:border-sky focus-visible:ring-3 focus-visible:ring-sky/25";

export function AlertCard({ alert, currencies }: { alert: AlertCardData; currencies: string[] }) {
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [error, setError] = useState<string>();
  const [pending, startTransition] = useAction(setError);

  function run(action: () => Promise<{ ok: boolean; formError?: string }>, after?: () => void) {
    setError(undefined);
    startTransition(async () => {
      const res = await action();
      if (!res.ok) {
        setError(res.formError ?? "Something went wrong.");
        return;
      }
      after?.();
      router.refresh();
    });
  }

  function submitEdit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const get = (k: string) => String(fd.get(k) ?? "").trim();
    if (alert.kind === "request") {
      run(
        () =>
          updateSavedSearchAction(alert.id, {
            name: get("name"),
            filters: { from: get("from"), to: get("to"), date: get("date"), maxKg: get("maxKg") },
            frequency: get("frequency"),
            flexDays: 0,
          }),
        () => setEditing(false),
      );
      return;
    }
    const earliest = get("after");
    const latest = get("before");
    const filters: Record<string, string> = {
      from: get("from"),
      to: get("to"),
      minKg: get("minKg"),
      currency: get("currency"),
      minPrice: get("minPrice"),
      maxPrice: get("maxPrice"),
      airline: get("airline"),
    };
    if (earliest && earliest === latest) filters.date = earliest;
    else {
      filters.after = earliest;
      filters.before = latest;
    }
    run(
      () =>
        updateSavedSearchAction(alert.id, {
          name: get("name"),
          filters,
          frequency: get("frequency"),
          flexDays: fd.get("flex") ? 3 : 0,
        }),
      () => setEditing(false),
    );
  }

  const f = alert.filters;
  const request = alert.kind === "request";
  const noun = request ? "request" : "listing";
  // Keep a saved currency selectable even if it's no longer offered.
  const currencyOptions =
    f.currency && !currencies.includes(f.currency) ? [...currencies, f.currency] : currencies;

  return (
    <li className="rounded-2xl border bg-white p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="font-display text-lg font-semibold text-navy">{alert.name}</p>
          <p className="text-sm text-muted-foreground">{alert.description}</p>
        </div>
        <span
          className={cn(
            "inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold",
            alert.alertsPaused
              ? "bg-muted text-muted-foreground"
              : "bg-emerald-100 text-emerald-900",
          )}
        >
          {alert.alertsPaused ? (
            <BellOffIcon className="size-3" aria-hidden="true" />
          ) : (
            <BellIcon className="size-3" aria-hidden="true" />
          )}
          {alert.alertsPaused
            ? "Paused"
            : alert.frequency === "daily"
              ? "Daily email"
              : "Instant email"}
        </span>
      </div>

      <p className="mt-3 text-sm text-muted-foreground">
        {alert.matches === 0
          ? `No new matching ${noun}s yet.`
          : `${alert.matches} matching ${alert.matches === 1 ? noun : `${noun}s`} so far${alert.lastMatchLabel ? `, latest ${alert.lastMatchLabel}` : ""}.`}
      </p>
      {alert.datesPassed && (
        <p className="mt-2 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900">
          The dates in this search have passed, so it won’t match new {noun}s. Edit the dates or
          delete it.
        </p>
      )}

      {editing ? (
        <form onSubmit={submitEdit} className="mt-4 space-y-4 border-t pt-4">
          <Field label="Name">
            <input name="name" defaultValue={alert.name} maxLength={60} className={inputClass} />
          </Field>
          {request ? (
            <div className="grid gap-4 sm:grid-cols-2">
              <PlaceInput
                name="from"
                label="From"
                defaultValue={f.from ?? ""}
                placeholder="City or country"
                labelClassName="text-sm font-medium text-navy"
                inputClassName={inputClass}
              />
              <PlaceInput
                name="to"
                label="To"
                defaultValue={f.to ?? ""}
                placeholder="City or country"
                labelClassName="text-sm font-medium text-navy"
                inputClassName={inputClass}
              />
              <Field label="Your travel date">
                <input type="date" name="date" defaultValue={f.date ?? ""} className={inputClass} />
              </Field>
              <Field label="Most you can carry (kg)">
                <input
                  type="number"
                  name="maxKg"
                  min={0}
                  max={32}
                  step="0.5"
                  defaultValue={f.maxKg ?? ""}
                  className={inputClass}
                />
              </Field>
            </div>
          ) : (
            <>
              <div className="grid gap-4 sm:grid-cols-2">
                <PlaceInput
                  name="from"
                  label="From"
                  defaultValue={f.from ?? ""}
                  placeholder="City or country"
                  labelClassName="text-sm font-medium text-navy"
                  inputClassName={inputClass}
                />
                <PlaceInput
                  name="to"
                  label="To"
                  defaultValue={f.to ?? ""}
                  placeholder="City or country"
                  labelClassName="text-sm font-medium text-navy"
                  inputClassName={inputClass}
                />
                <Field label="Earliest departure">
                  <input
                    type="date"
                    name="after"
                    defaultValue={f.date ?? f.after ?? ""}
                    className={inputClass}
                  />
                </Field>
                <Field label="Latest departure">
                  <input
                    type="date"
                    name="before"
                    defaultValue={f.date ?? f.before ?? ""}
                    className={inputClass}
                  />
                </Field>
                <Field label="Minimum space (kg)">
                  <input
                    type="number"
                    name="minKg"
                    min={0}
                    max={100}
                    step="0.5"
                    defaultValue={f.minKg ?? ""}
                    className={inputClass}
                  />
                </Field>
                <Field label="Airline">
                  <input
                    name="airline"
                    defaultValue={f.airline ?? ""}
                    maxLength={80}
                    className={inputClass}
                  />
                </Field>
                <Field label="Currency">
                  <select name="currency" defaultValue={f.currency ?? ""} className={inputClass}>
                    <option value="">Any</option>
                    {currencyOptions.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </Field>
                <div className="grid grid-cols-2 gap-3">
                  <Field label="Min price/kg">
                    <input
                      name="minPrice"
                      inputMode="decimal"
                      defaultValue={f.minPrice ?? ""}
                      className={inputClass}
                    />
                  </Field>
                  <Field label="Max price/kg">
                    <input
                      name="maxPrice"
                      inputMode="decimal"
                      defaultValue={f.maxPrice ?? ""}
                      className={inputClass}
                    />
                  </Field>
                </div>
              </div>
              <p className="text-xs text-muted-foreground">
                Price limits only apply when a currency is chosen. Leave both dates empty for any
                date.
              </p>
            </>
          )}
          <fieldset className="space-y-2">
            <legend className="text-sm font-medium text-navy">How often</legend>
            <label className="flex items-center gap-2 text-sm">
              <input
                type="radio"
                name="frequency"
                value="instant"
                defaultChecked={alert.frequency === "instant"}
                className="size-4 accent-navy"
              />
              As soon as one is posted
            </label>
            <label className="flex items-center gap-2 text-sm">
              <input
                type="radio"
                name="frequency"
                value="daily"
                defaultChecked={alert.frequency === "daily"}
                className="size-4 accent-navy"
              />
              Once a day, in one email
            </label>
          </fieldset>
          {!request && (
            <label className="flex items-start gap-2 text-sm">
              <input
                type="checkbox"
                name="flex"
                defaultChecked={alert.flexDays > 0}
                className="mt-0.5 size-4 accent-navy"
              />
              Include trips up to 3 days either side of my dates
            </label>
          )}
          <div className="flex gap-2">
            <Button type="submit" disabled={pending} className="rounded-xl">
              {pending && <LoaderIcon className="size-4 animate-spin" aria-hidden="true" />}
              Save changes
            </Button>
            <Button
              type="button"
              variant="ghost"
              className="rounded-xl"
              onClick={() => setEditing(false)}
            >
              Cancel
            </Button>
          </div>
        </form>
      ) : (
        <div className="mt-4 flex flex-wrap items-center gap-2 border-t pt-4">
          <Link
            href={alert.resultsHref}
            className={cn(buttonVariants({ size: "sm" }), "rounded-lg")}
          >
            {request ? "See requests" : "See listings"}
          </Link>
          <Button
            variant="outline"
            size="sm"
            className="rounded-lg"
            onClick={() => setEditing(true)}
          >
            Edit
          </Button>
          <Button
            variant="outline"
            size="sm"
            className="rounded-lg"
            disabled={pending}
            onClick={() => run(() => setAlertPausedAction(alert.id, !alert.alertsPaused))}
          >
            {alert.alertsPaused ? "Resume alerts" : "Pause alerts"}
          </Button>
          {confirmDelete ? (
            <span className="flex items-center gap-2 text-sm">
              Delete this saved search?
              <Button
                variant="destructive"
                size="sm"
                className="rounded-lg"
                disabled={pending}
                onClick={() => run(() => deleteSavedSearchAction(alert.id))}
              >
                Yes, delete
              </Button>
              <Button
                variant="ghost"
                size="sm"
                className="rounded-lg"
                onClick={() => setConfirmDelete(false)}
              >
                Keep
              </Button>
            </span>
          ) : (
            <Button
              variant="ghost"
              size="sm"
              className="rounded-lg text-destructive hover:text-destructive"
              onClick={() => setConfirmDelete(true)}
            >
              Delete
            </Button>
          )}
          {pending && (
            <LoaderIcon
              className="size-4 animate-spin text-muted-foreground"
              aria-label="Working"
            />
          )}
        </div>
      )}
      {error && (
        <p role="alert" className="mt-3 text-sm font-medium text-destructive">
          {error}
        </p>
      )}
    </li>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block space-y-1.5">
      <span className="text-sm font-medium text-navy">{label}</span>
      {children}
    </label>
  );
}
