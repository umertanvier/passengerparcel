"use client";

import { useRouter } from "next/navigation";
import { SORT_LABELS, SORTS, searchHref, type SearchFilters, type Sort } from "@/lib/search-params";

/** Changes the sort order, keeping every filter. */
export function SortSelect({ filters }: { filters: SearchFilters }) {
  const router = useRouter();
  return (
    <label className="flex items-center gap-2 text-sm">
      <span className="text-muted-foreground">Sort by</span>
      <select
        value={filters.sort}
        onChange={(e) =>
          router.push(searchHref(filters, { sort: e.target.value as Sort, page: 1 }))
        }
        className="h-9 rounded-lg border border-input bg-white px-2 text-sm font-medium text-navy shadow-xs outline-none focus-visible:border-sky focus-visible:ring-3 focus-visible:ring-sky/25"
      >
        {SORTS.map((s) => (
          <option key={s} value={s}>
            {SORT_LABELS[s]}
          </option>
        ))}
      </select>
    </label>
  );
}
