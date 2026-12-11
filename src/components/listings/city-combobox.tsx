"use client";

import { useEffect, useId, useRef, useState } from "react";
import { CheckIcon, LoaderIcon, MapPinIcon } from "lucide-react";
import { cn } from "@/lib/utils";

export type CityOption = { id: number; name: string };

/**
 * Accessible city autocomplete (ARIA combobox pattern). Searches
 * /api/cities within the chosen country. A city must be picked from the list.
 */
export function CityCombobox({
  label,
  countryCode,
  value,
  onChange,
  error,
  disabled,
}: {
  label: string;
  countryCode: string;
  value: CityOption | null;
  onChange: (city: CityOption | null) => void;
  error?: string;
  disabled?: boolean;
}) {
  const id = useId();
  const listId = `${id}-list`;
  const [query, setQuery] = useState(value?.name ?? "");
  const [options, setOptions] = useState<CityOption[]>([]);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const [loading, setLoading] = useState(false);
  const requestId = useRef(0);

  // When the country changes, clear the typed text (adjusting state during render,
  // as React recommends, rather than in an effect).
  const [prevCountry, setPrevCountry] = useState(countryCode);
  if (countryCode !== prevCountry) {
    setPrevCountry(countryCode);
    setQuery(value?.name ?? "");
    setOptions([]);
  }

  useEffect(() => {
    if (!open || !countryCode) return;
    const current = ++requestId.current;
    const timer = setTimeout(async () => {
      setLoading(true);
      try {
        const res = await fetch(
          `/api/cities?country=${countryCode}&q=${encodeURIComponent(query)}`,
        );
        const json = (await res.json()) as { cities?: CityOption[] };
        if (current === requestId.current) {
          setOptions(json.cities ?? []);
          setActive(0);
        }
      } catch {
        if (current === requestId.current) setOptions([]);
      } finally {
        if (current === requestId.current) setLoading(false);
      }
    }, 200);
    return () => clearTimeout(timer);
  }, [query, open, countryCode]);

  function choose(option: CityOption) {
    onChange(option);
    setQuery(option.name);
    setOpen(false);
  }

  const noCountry = !countryCode;

  return (
    <div className="relative space-y-1.5">
      <label htmlFor={id} className="text-sm font-medium text-navy">
        {label}
      </label>
      <div className="relative">
        <MapPinIcon className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
        <input
          id={id}
          role="combobox"
          aria-expanded={open}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={open && options[active] ? `${id}-opt-${active}` : undefined}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${id}-error` : undefined}
          autoComplete="off"
          disabled={disabled || noCountry}
          placeholder={noCountry ? "Choose a country first" : "Start typing a city"}
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setOpen(true);
            if (value) onChange(null);
          }}
          onFocus={() => setOpen(true)}
          onBlur={() => setTimeout(() => setOpen(false), 150)}
          onKeyDown={(e) => {
            if (e.key === "ArrowDown") {
              e.preventDefault();
              setOpen(true);
              setActive((a) => Math.min(a + 1, options.length - 1));
            } else if (e.key === "ArrowUp") {
              e.preventDefault();
              setActive((a) => Math.max(a - 1, 0));
            } else if (e.key === "Enter" && open && options[active]) {
              e.preventDefault();
              choose(options[active]);
            } else if (e.key === "Escape") {
              setOpen(false);
            }
          }}
          className="h-11 w-full rounded-xl border border-input bg-white pr-9 pl-9 text-[15px] shadow-xs outline-none placeholder:text-muted-foreground focus-visible:border-sky focus-visible:ring-3 focus-visible:ring-sky/25 disabled:bg-muted disabled:opacity-70 aria-invalid:border-destructive"
        />
        {loading && (
          <LoaderIcon className="absolute top-1/2 right-3 size-4 -translate-y-1/2 animate-spin text-muted-foreground" />
        )}
        {!loading && value && (
          <CheckIcon className="absolute top-1/2 right-3 size-4 -translate-y-1/2 text-emerald-600" />
        )}
      </div>
      {open && !noCountry && (
        <ul
          id={listId}
          role="listbox"
          aria-label={`${label} suggestions`}
          className="absolute z-30 mt-1 max-h-64 w-full overflow-auto rounded-xl border bg-white p-1 shadow-lg"
        >
          {options.length === 0 && !loading ? (
            <li className="px-3 py-2 text-sm text-muted-foreground">
              No matching cities. Try a nearby larger city.
            </li>
          ) : (
            options.map((o, i) => (
              <li
                key={o.id}
                id={`${id}-opt-${i}`}
                role="option"
                aria-selected={i === active}
                onMouseDown={(e) => {
                  e.preventDefault();
                  choose(o);
                }}
                onMouseEnter={() => setActive(i)}
                className={cn(
                  "cursor-pointer rounded-lg px-3 py-2 text-sm",
                  i === active ? "bg-sky-mist text-navy" : "text-foreground",
                )}
              >
                {o.name}
              </li>
            ))
          )}
        </ul>
      )}
      {error && (
        <p id={`${id}-error`} className="text-xs font-medium text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}
