"use client";

import { useId } from "react";
import { useRouter } from "next/navigation";

/**
 * Jump to any country's help page. Countries with reviewed information are
 * listed first; every other country still has a page with worldwide links.
 */
export function CountryPicker({
  reviewed,
  all,
}: {
  reviewed: { code: string; name: string }[];
  all: { code: string; name: string }[];
}) {
  const id = useId();
  const router = useRouter();
  const reviewedCodes = new Set(reviewed.map((c) => c.code));
  const others = all.filter((c) => !reviewedCodes.has(c.code));
  return (
    <form
      action="/help/countries"
      className="flex flex-col gap-2 sm:flex-row"
      onSubmit={(e) => {
        e.preventDefault();
        const code = new FormData(e.currentTarget).get("code");
        if (code) router.push(`/help/countries/${String(code).toLowerCase()}`);
      }}
    >
      <label htmlFor={id} className="sr-only">
        Country
      </label>
      <select
        id={id}
        name="code"
        required
        defaultValue=""
        className="h-11 w-full rounded-xl border border-input bg-white px-3 text-sm text-foreground shadow-xs outline-none focus-visible:border-sky focus-visible:ring-3 focus-visible:ring-sky/25 sm:max-w-sm"
      >
        <option value="" disabled>
          Choose a country
        </option>
        {reviewed.length > 0 && (
          <optgroup label="Reviewed emergency information">
            {reviewed.map((c) => (
              <option key={c.code} value={c.code}>
                {c.name}
              </option>
            ))}
          </optgroup>
        )}
        <optgroup label={reviewed.length ? "Other countries" : "All countries"}>
          {others.map((c) => (
            <option key={c.code} value={c.code}>
              {c.name}
            </option>
          ))}
        </optgroup>
      </select>
      <button
        type="submit"
        className="h-11 rounded-xl bg-sky px-5 text-sm font-semibold text-navy transition-colors hover:bg-sky/90"
      >
        Show help
      </button>
    </form>
  );
}
