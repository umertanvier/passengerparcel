/**
 * Search filters <-> URL query string. Parsing is lenient: invalid values are
 * dropped instead of causing errors, so any shared or hand-edited URL works.
 * Used by the explore page, the homepage search and (M6) saved searches.
 */
import { isIsoDate } from "@/lib/listing-rules";

export const SORTS = [
  "soonest",
  "latest",
  "price_low",
  "price_high",
  "newest",
  "capacity",
] as const;
export type Sort = (typeof SORTS)[number];

export const SORT_LABELS: Record<Sort, string> = {
  soonest: "Soonest departure",
  latest: "Latest departure",
  price_low: "Lowest price per kg",
  price_high: "Highest price per kg",
  newest: "Most recently published",
  capacity: "Most space available",
};

export type SearchFilters = {
  /** Free text: "Karachi", "Pakistan" or "Karachi, Pakistan". */
  from?: string;
  to?: string;
  /** Exact departure date. Takes priority over the range. */
  date?: string;
  /** Date range (inclusive). Either end may be open. */
  after?: string;
  before?: string;
  minKg?: number;
  /** Major units in `currency`, e.g. "12.50". Only applied with a currency. */
  minPrice?: string;
  maxPrice?: string;
  currency?: string;
  airline?: string;
  sort: Sort;
  page: number;
};

export const MAX_PAGE = 50;

type RawParams = Record<string, string | string[] | undefined> | URLSearchParams;

function get(params: RawParams, key: string): string {
  const v = params instanceof URLSearchParams ? params.get(key) : params[key];
  const first = Array.isArray(v) ? v[0] : v;
  return (first ?? "").trim();
}

const text = (v: string, max = 100) => v.replace(/\s+/g, " ").slice(0, max) || undefined;
const date = (v: string) => (isIsoDate(v) ? v : undefined);
const price = (v: string) => (/^\d{1,9}(\.\d{1,3})?$/.test(v) ? v : undefined);

export function parseSearchParams(params: RawParams): SearchFilters {
  const exact = date(get(params, "date"));
  let after = exact ? undefined : date(get(params, "after"));
  let before = exact ? undefined : date(get(params, "before"));
  if (after && before && after > before) [after, before] = [before, after];

  const minKgRaw = Number(get(params, "minKg"));
  const minKg =
    Number.isFinite(minKgRaw) && minKgRaw > 0
      ? Math.min(Math.round(minKgRaw * 10) / 10, 100)
      : undefined;

  let minPrice = price(get(params, "minPrice"));
  let maxPrice = price(get(params, "maxPrice"));
  if (minPrice && maxPrice && Number(minPrice) > Number(maxPrice)) {
    [minPrice, maxPrice] = [maxPrice, minPrice];
  }

  const currency = get(params, "currency").toUpperCase();
  const sort = get(params, "sort") as Sort;
  const page = Number.parseInt(get(params, "page"), 10);

  return {
    from: text(get(params, "from")),
    to: text(get(params, "to")),
    date: exact,
    after,
    before,
    minKg,
    minPrice,
    maxPrice,
    currency: /^[A-Z]{3}$/.test(currency) ? currency : undefined,
    airline: text(get(params, "airline"), 80),
    sort: SORTS.includes(sort) ? sort : "soonest",
    page: Number.isFinite(page) && page > 1 ? Math.min(page, MAX_PAGE) : 1,
  };
}

/** Builds "/explore?from=...". Defaults (sort=soonest, page=1) are left out. */
export function searchHref(filters: SearchFilters, overrides: Partial<SearchFilters> = {}) {
  const f = { ...filters, ...overrides };
  const q = new URLSearchParams();
  const put = (k: string, v: string | number | undefined) => {
    if (v !== undefined && v !== "") q.set(k, String(v));
  };
  put("from", f.from);
  put("to", f.to);
  put("date", f.date);
  if (!f.date) {
    put("after", f.after);
    put("before", f.before);
  }
  put("minKg", f.minKg);
  put("minPrice", f.minPrice);
  put("maxPrice", f.maxPrice);
  put("currency", f.currency);
  put("airline", f.airline);
  if (f.sort !== "soonest") put("sort", f.sort);
  if (f.page > 1) put("page", f.page);
  const qs = q.toString();
  return qs ? `/explore?${qs}` : "/explore";
}

/** Filters other than origin/destination/sort/page that narrow the results. */
export function hasRefinements(f: Omit<SearchFilters, "sort" | "page">) {
  return Boolean(
    f.date || f.after || f.before || f.minKg || f.minPrice || f.maxPrice || f.currency || f.airline,
  );
}

/** Price filters only make sense within one currency (we don't convert currencies). */
export function priceFilterActive(f: Pick<SearchFilters, "currency" | "minPrice" | "maxPrice">) {
  return Boolean(f.currency && (f.minPrice || f.maxPrice));
}
