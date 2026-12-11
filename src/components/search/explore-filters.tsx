"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import {
  CalendarIcon,
  MapPinIcon,
  PlaneLandingIcon,
  SearchIcon,
  SlidersHorizontalIcon,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { PlaceInput } from "@/components/search/place-input";
import { hasRefinements, searchHref, type SearchFilters } from "@/lib/search-params";
import { cn } from "@/lib/utils";

type DateMode = "any" | "on" | "between";

const fieldClass =
  "h-10 w-full rounded-lg border border-input bg-white px-3 text-sm shadow-xs outline-none focus-visible:border-sky focus-visible:ring-3 focus-visible:ring-sky/25";
const labelClass = "text-xs font-semibold text-navy";

/** Leaves empty fields out of the URL so shared links stay short. */
function dropEmptyFields(e: FormEvent<HTMLFormElement>) {
  const form = e.currentTarget;
  const emptied: (HTMLInputElement | HTMLSelectElement)[] = [];
  for (const el of Array.from(form.elements)) {
    if (
      (el instanceof HTMLInputElement || el instanceof HTMLSelectElement) &&
      el.name &&
      !el.value
    ) {
      el.disabled = true;
      emptied.push(el);
    }
  }
  // Re-enable for when the page is restored from the back/forward cache.
  setTimeout(() => emptied.forEach((el) => (el.disabled = false)), 0);
}

export function ExploreFilters({
  filters,
  currencies,
}: {
  filters: SearchFilters;
  currencies: { code: string; name: string }[];
}) {
  const [mode, setMode] = useState<DateMode>(
    filters.date ? "on" : filters.after || filters.before ? "between" : "any",
  );
  const currencyOptions =
    filters.currency && !currencies.some((c) => c.code === filters.currency)
      ? [...currencies, { code: filters.currency, name: filters.currency }]
      : currencies;

  return (
    <form
      action="/explore"
      method="get"
      role="search"
      aria-label="Search listings"
      onSubmit={dropEmptyFields}
      className="rounded-2xl bg-white p-3 text-foreground shadow-2xl shadow-navy-deep/40 sm:p-4"
    >
      {filters.sort !== "soonest" && <input type="hidden" name="sort" value={filters.sort} />}

      <div className="grid gap-2 md:grid-cols-[1fr_1fr_1.1fr]">
        <PlaceInput
          name="from"
          label="From"
          icon={<MapPinIcon className="size-3.5" aria-hidden="true" />}
          placeholder="City or country"
          defaultValue={filters.from}
          className="flex flex-col rounded-xl px-3 py-2 transition-colors focus-within:bg-sky-mist hover:bg-muted"
          labelClassName="flex items-center gap-1.5 text-xs font-semibold text-navy"
          inputClassName="mt-0.5 w-full bg-transparent text-sm outline-none placeholder:text-muted-foreground"
        />
        <PlaceInput
          name="to"
          label="To"
          icon={<PlaneLandingIcon className="size-3.5" aria-hidden="true" />}
          placeholder="City or country"
          defaultValue={filters.to}
          className="flex flex-col rounded-xl px-3 py-2 transition-colors focus-within:bg-sky-mist hover:bg-muted"
          labelClassName="flex items-center gap-1.5 text-xs font-semibold text-navy"
          inputClassName="mt-0.5 w-full bg-transparent text-sm outline-none placeholder:text-muted-foreground"
        />
        <fieldset className="rounded-xl px-3 py-2">
          <legend className="sr-only">Departure date</legend>
          <div
            className="flex items-center gap-1.5 text-xs font-semibold text-navy"
            aria-hidden="true"
          >
            <CalendarIcon className="size-3.5" /> Departing
          </div>
          <div className="mt-1 flex gap-1" role="radiogroup" aria-label="Departure date">
            {(
              [
                ["any", "Any date"],
                ["on", "On a date"],
                ["between", "Between"],
              ] as const
            ).map(([value, label]) => (
              <label
                key={value}
                className={cn(
                  "cursor-pointer rounded-full border px-2.5 py-1 text-xs font-medium transition-colors has-focus-visible:ring-3 has-focus-visible:ring-sky/30",
                  mode === value ? "border-navy bg-navy text-white" : "hover:bg-muted",
                )}
              >
                <input
                  type="radio"
                  name="dateMode"
                  value={value}
                  checked={mode === value}
                  onChange={() => setMode(value)}
                  className="sr-only"
                  form="__none" // UI only: not submitted
                />
                {label}
              </label>
            ))}
          </div>
          {mode === "on" && (
            <input
              type="date"
              name="date"
              aria-label="Departure date"
              defaultValue={filters.date}
              className="mt-2 w-full bg-transparent text-sm outline-none"
            />
          )}
          {mode === "between" && (
            <div className="mt-2 grid grid-cols-2 gap-2">
              <input
                type="date"
                name="after"
                aria-label="Earliest departure"
                defaultValue={filters.after}
                className="w-full bg-transparent text-sm outline-none"
              />
              <input
                type="date"
                name="before"
                aria-label="Latest departure"
                defaultValue={filters.before}
                className="w-full bg-transparent text-sm outline-none"
              />
            </div>
          )}
        </fieldset>
      </div>

      <details
        className="group mt-2 border-t pt-2"
        open={hasRefinements({ ...filters, date: undefined, after: undefined, before: undefined })}
      >
        <summary className="flex w-fit cursor-pointer list-none items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-medium text-navy hover:bg-muted [&::-webkit-details-marker]:hidden">
          <SlidersHorizontalIcon className="size-4" aria-hidden="true" /> More filters
        </summary>
        <div className="grid gap-4 px-3 pt-2 pb-1 sm:grid-cols-2 lg:grid-cols-4">
          <label className="space-y-1">
            <span className={labelClass}>Minimum space (kg)</span>
            <input
              type="number"
              name="minKg"
              min={0.5}
              max={100}
              step={0.5}
              inputMode="decimal"
              defaultValue={filters.minKg}
              className={fieldClass}
            />
          </label>
          <label className="space-y-1">
            <span className={labelClass}>Airline</span>
            <input
              type="text"
              name="airline"
              maxLength={80}
              defaultValue={filters.airline}
              placeholder="Any airline"
              className={fieldClass}
            />
          </label>
          <label className="space-y-1">
            <span className={labelClass}>Currency</span>
            <select name="currency" defaultValue={filters.currency ?? ""} className={fieldClass}>
              <option value="">Any currency</option>
              {currencyOptions.map((c) => (
                <option key={c.code} value={c.code}>
                  {c.code} · {c.name}
                </option>
              ))}
            </select>
          </label>
          <fieldset className="space-y-1">
            <legend className={labelClass}>Price per kg</legend>
            <div className="grid grid-cols-2 gap-2">
              <input
                type="text"
                name="minPrice"
                inputMode="decimal"
                aria-label="Minimum price per kg"
                placeholder="Min"
                defaultValue={filters.minPrice}
                className={fieldClass}
              />
              <input
                type="text"
                name="maxPrice"
                inputMode="decimal"
                aria-label="Maximum price per kg"
                placeholder="Max"
                defaultValue={filters.maxPrice}
                className={fieldClass}
              />
            </div>
            <p className="text-[11px] text-muted-foreground">
              Choose a currency to filter by price.
            </p>
          </fieldset>
        </div>
      </details>

      <div className="mt-3 flex flex-wrap items-center justify-end gap-3">
        <Link
          href={searchHref({ sort: filters.sort, page: 1 })}
          className="text-sm font-medium text-muted-foreground hover:text-navy"
        >
          Clear all
        </Link>
        <Button type="submit" size="lg" className="h-11 gap-2 rounded-xl px-6">
          <SearchIcon aria-hidden="true" /> Search
        </Button>
      </div>
    </form>
  );
}
