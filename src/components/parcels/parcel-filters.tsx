"use client";

import type { FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CalendarIcon, MapPinIcon, PlaneLandingIcon, ScaleIcon, SearchIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { PlaceInput } from "@/components/search/place-input";
import {
  PARCEL_SORT_LABELS,
  PARCEL_SORTS,
  parcelsHref,
  type ParcelFilters,
  type ParcelSort,
} from "@/lib/parcel-search-params";
import { PARCEL_LIMITS } from "@/lib/validation/parcel-request";

const cell =
  "flex flex-col rounded-xl px-3 py-2 transition-colors focus-within:bg-sky-mist hover:bg-muted";
const cellLabel = "flex items-center gap-1.5 text-xs font-semibold text-navy";
const cellInput =
  "mt-0.5 w-full bg-transparent text-sm outline-none placeholder:text-muted-foreground";

/** Leaves empty fields out of the URL so shared links stay short. */
function dropEmptyFields(e: FormEvent<HTMLFormElement>) {
  const emptied: HTMLInputElement[] = [];
  for (const el of Array.from(e.currentTarget.elements)) {
    if (el instanceof HTMLInputElement && el.name && !el.value) {
      el.disabled = true;
      emptied.push(el);
    }
  }
  // Re-enable for when the page is restored from the back/forward cache.
  setTimeout(() => emptied.forEach((el) => (el.disabled = false)), 0);
}

/** Route search for parcel requests, from a traveller's point of view. */
export function ParcelFiltersForm({ filters }: { filters: ParcelFilters }) {
  return (
    <form
      action="/parcels"
      method="get"
      role="search"
      aria-label="Search parcel requests"
      onSubmit={dropEmptyFields}
      className="rounded-2xl bg-white p-3 text-foreground shadow-2xl shadow-navy-deep/40 sm:p-4"
    >
      {filters.sort !== "needed_soonest" && (
        <input type="hidden" name="sort" value={filters.sort} />
      )}
      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-[1fr_1fr_0.8fr_0.7fr]">
        <PlaceInput
          name="from"
          label="Flying from"
          icon={<MapPinIcon className="size-3.5" aria-hidden="true" />}
          placeholder="City or country"
          defaultValue={filters.from}
          className={cell}
          labelClassName={cellLabel}
          inputClassName={cellInput}
        />
        <PlaceInput
          name="to"
          label="Flying to"
          icon={<PlaneLandingIcon className="size-3.5" aria-hidden="true" />}
          placeholder="City or country"
          defaultValue={filters.to}
          className={cell}
          labelClassName={cellLabel}
          inputClassName={cellInput}
        />
        <label className={cell}>
          <span className={cellLabel}>
            <CalendarIcon className="size-3.5" aria-hidden="true" /> Travelling on
          </span>
          <input type="date" name="date" defaultValue={filters.date} className={cellInput} />
        </label>
        <label className={cell}>
          <span className={cellLabel}>
            <ScaleIcon className="size-3.5" aria-hidden="true" /> Space you have (kg)
          </span>
          <input
            type="number"
            name="maxKg"
            min={0.5}
            max={PARCEL_LIMITS.maxWeightKg}
            step={0.5}
            inputMode="decimal"
            placeholder="Any"
            defaultValue={filters.maxKg}
            className={cellInput}
          />
        </label>
      </div>
      <div className="mt-3 flex flex-wrap items-center justify-between gap-3 border-t pt-3">
        <p className="px-3 text-xs text-muted-foreground">
          A travel date shows requests still needed on or after that day.
        </p>
        <div className="flex items-center gap-3">
          <Link
            href={parcelsHref({ sort: filters.sort, page: 1 })}
            className="text-sm font-medium text-muted-foreground hover:text-navy"
          >
            Clear all
          </Link>
          <Button type="submit" size="lg" className="h-11 gap-2 rounded-xl px-6">
            <SearchIcon aria-hidden="true" /> Search
          </Button>
        </div>
      </div>
    </form>
  );
}

/** Changes the sort order, keeping every filter. */
export function ParcelSortSelect({ filters }: { filters: ParcelFilters }) {
  const router = useRouter();
  return (
    <label className="flex items-center gap-2 text-sm">
      <span className="text-muted-foreground">Sort by</span>
      <select
        value={filters.sort}
        onChange={(e) =>
          router.push(parcelsHref(filters, { sort: e.target.value as ParcelSort, page: 1 }))
        }
        className="h-9 rounded-lg border border-input bg-white px-2 text-sm font-medium text-navy shadow-xs outline-none focus-visible:border-sky focus-visible:ring-3 focus-visible:ring-sky/25"
      >
        {PARCEL_SORTS.map((s) => (
          <option key={s} value={s}>
            {PARCEL_SORT_LABELS[s]}
          </option>
        ))}
      </select>
    </label>
  );
}
