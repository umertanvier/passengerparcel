"use client";

import { useId, useState, useSyncExternalStore } from "react";
import { useAction } from "@/lib/use-action";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { BellPlusIcon, CheckCircle2Icon, LoaderIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { saveSearchAction } from "@/app/dashboard/alerts/actions";
import type { SavedFilters } from "@/db/schema";
import { cn } from "@/lib/utils";

const ANCHOR = "save-search";

/**
 * "Save this search" with email alerts. Signed-out visitors are sent to sign
 * in and brought back here with the panel open.
 */
export function SaveSearch({
  filters,
  defaultName,
  prominent = false,
  kind = "space",
}: {
  filters: SavedFilters;
  defaultName: string;
  /** Larger call to action, used when a search has no results. */
  prominent?: boolean;
  /** Follow luggage space listings (default) or parcel requests. */
  kind?: "space" | "request";
}) {
  const request = kind === "request";
  // Its own anchor, so a page can offer both kinds without clashing.
  const anchor = request ? "save-request-search" : ANCHOR;
  const router = useRouter();
  const id = useId();
  const [openState, setOpen] = useState<boolean | null>(null);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string>();
  const [pending, startTransition] = useAction(setError);
  const [name, setName] = useState(defaultName);
  const [frequency, setFrequency] = useState<"instant" | "daily">("instant");
  const [flex, setFlex] = useState(false);
  // Flexible dates are only offered for trips.
  const hasDates = !request && Boolean(filters.date || filters.after || filters.before);

  // Back from signing in (URL ends #save-search): start with the panel open.
  const returnedFromSignIn = useSyncExternalStore(
    noopSubscribe,
    () => window.location.hash === `#${anchor}`,
    () => false,
  );
  const open = openState ?? returnedFromSignIn;

  function save() {
    setError(undefined);
    startTransition(async () => {
      const res = await saveSearchAction({
        kind,
        name,
        filters,
        frequency,
        flexDays: hasDates && flex ? 3 : 0,
      });
      if (res.ok) {
        setSaved(true);
        return;
      }
      if (res.needsSignIn) {
        const here = `${window.location.pathname}${window.location.search}#${anchor}`;
        router.push(`/sign-in?next=${encodeURIComponent(here)}`);
        return;
      }
      setError(res.formError ?? "Something went wrong. Please try again.");
    });
  }

  if (saved) {
    return (
      <div
        role="status"
        className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-950"
      >
        <CheckCircle2Icon className="size-4" aria-hidden="true" />
        <span>
          Saved. We’ll email you{" "}
          {frequency === "daily" ? "a daily summary of" : "as soon as there are"} new matching{" "}
          {request ? "parcel requests" : "listings"}.
        </span>
        <Link href="/dashboard/alerts" className="font-semibold underline">
          Manage alerts
        </Link>
      </div>
    );
  }

  if (!open) {
    return (
      <Button
        id={anchor}
        variant={prominent ? "default" : "outline"}
        size={prominent ? "lg" : "sm"}
        className="rounded-xl"
        onClick={() => setOpen(true)}
      >
        <BellPlusIcon className="size-4" aria-hidden="true" />
        {prominent
          ? request
            ? "Email me about new requests"
            : "Email me when a listing matches"
          : "Save search & get alerts"}
      </Button>
    );
  }

  return (
    <div
      id={anchor}
      className={cn(
        "w-full max-w-md space-y-4 rounded-2xl border bg-white p-4 text-left shadow-sm sm:p-5",
      )}
    >
      <div>
        <p className="font-semibold text-navy">Get email alerts for this search</p>
        <p className="text-sm text-muted-foreground">
          We’ll email you when a new {request ? "parcel request" : "listing"} matches. You can pause
          or delete it any time.
        </p>
      </div>
      <div className="space-y-1.5">
        <label htmlFor={`${id}-name`} className="text-sm font-medium text-navy">
          Name
        </label>
        <input
          id={`${id}-name`}
          value={name}
          maxLength={60}
          onChange={(e) => setName(e.target.value)}
          className="h-10 w-full rounded-xl border border-input px-3 text-[15px] outline-none focus-visible:border-sky focus-visible:ring-3 focus-visible:ring-sky/25"
        />
      </div>
      <fieldset className="space-y-2">
        <legend className="text-sm font-medium text-navy">How often</legend>
        {(
          [
            ["instant", "As soon as one is posted"],
            ["daily", "Once a day, in one email"],
          ] as const
        ).map(([value, label]) => (
          <label key={value} className="flex items-center gap-2 text-sm">
            <input
              type="radio"
              name={`${id}-frequency`}
              checked={frequency === value}
              onChange={() => setFrequency(value)}
              className="size-4 accent-navy"
            />
            {label}
          </label>
        ))}
      </fieldset>
      {hasDates && (
        <label className="flex items-start gap-2 text-sm">
          <input
            type="checkbox"
            checked={flex}
            onChange={(e) => setFlex(e.target.checked)}
            className="mt-0.5 size-4 accent-navy"
          />
          <span>Also tell me about trips up to 3 days either side of my dates</span>
        </label>
      )}
      {error && (
        <p role="alert" className="text-sm font-medium text-destructive">
          {error}
        </p>
      )}
      <div className="flex gap-2">
        <Button onClick={save} disabled={pending} className="rounded-xl">
          {pending && <LoaderIcon className="size-4 animate-spin" aria-hidden="true" />}
          Save search
        </Button>
        <Button variant="ghost" onClick={() => setOpen(false)} className="rounded-xl">
          Cancel
        </Button>
      </div>
    </div>
  );
}

const noopSubscribe = () => () => {};
