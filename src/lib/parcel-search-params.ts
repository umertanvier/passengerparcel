/**
 * Parcel request search filters <-> URL query string, for /parcels. Lenient
 * like the luggage space search: invalid values are dropped, so any shared or
 * hand-edited link still works.
 */
import { isIsoDate } from "@/lib/listing-rules";
import { PARCEL_LIMITS } from "@/lib/validation/parcel-request";

export const PARCEL_SORTS = ["needed_soonest", "newest", "lightest"] as const;
export type ParcelSort = (typeof PARCEL_SORTS)[number];

export const PARCEL_SORT_LABELS: Record<ParcelSort, string> = {
  needed_soonest: "Needed soonest",
  newest: "Most recently posted",
  lightest: "Lightest first",
};

const MAX_PAGE = 100;

export type ParcelFilters = {
  from?: string;
  to?: string;
  /** The traveller's travel date: requests still needed on or after it. */
  date?: string;
  /** The space the traveller has: requests up to this weight. */
  maxKg?: number;
  sort: ParcelSort;
  page: number;
};

type RawParams = URLSearchParams | Record<string, string | string[] | undefined>;

function get(params: RawParams, key: string): string {
  const v = params instanceof URLSearchParams ? params.get(key) : params[key];
  const first = Array.isArray(v) ? v[0] : v;
  return (first ?? "").trim();
}

const text = (v: string) => v.replace(/\s+/g, " ").slice(0, 100) || undefined;

export function parseParcelParams(params: RawParams): ParcelFilters {
  const kg = Number(get(params, "maxKg"));
  const sort = get(params, "sort") as ParcelSort;
  const page = Number.parseInt(get(params, "page"), 10);
  const date = get(params, "date");
  return {
    from: text(get(params, "from")),
    to: text(get(params, "to")),
    date: isIsoDate(date) ? date : undefined,
    maxKg:
      Number.isFinite(kg) && kg > 0
        ? Math.min(Math.round(kg * 10) / 10, PARCEL_LIMITS.maxWeightKg)
        : undefined,
    sort: PARCEL_SORTS.includes(sort) ? sort : "needed_soonest",
    page: Number.isFinite(page) && page > 1 ? Math.min(page, MAX_PAGE) : 1,
  };
}

/** Builds "/parcels?from=...". Defaults (sort, page 1) are left out. */
export function parcelsHref(filters: ParcelFilters, overrides: Partial<ParcelFilters> = {}) {
  const f = { ...filters, ...overrides };
  const q = new URLSearchParams();
  const put = (k: string, v: string | number | undefined) => {
    if (v !== undefined && v !== "") q.set(k, String(v));
  };
  put("from", f.from);
  put("to", f.to);
  put("date", f.date);
  put("maxKg", f.maxKg);
  if (f.sort !== "needed_soonest") put("sort", f.sort);
  if (f.page > 1) put("page", f.page);
  const qs = q.toString();
  return qs ? `/parcels?${qs}` : "/parcels";
}

/** True when anything narrows or reorders the default list. */
export function isFilteredParcelSearch(f: ParcelFilters) {
  return (
    parcelsHref({ ...f, sort: "needed_soonest", page: 1 }) !== "/parcels" ||
    f.sort !== "needed_soonest" ||
    f.page > 1
  );
}
