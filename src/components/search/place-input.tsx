"use client";

import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { GlobeIcon, MapPinIcon } from "lucide-react";
import { cn } from "@/lib/utils";

type Place = { label: string; kind: "city" | "country" };

/**
 * Free-text place box with suggestions (ARIA combobox). Unlike the listing
 * form's city picker, any text is allowed: it's a search, not a selection.
 * The value is submitted with the surrounding GET form.
 */
export function PlaceInput({
  name,
  defaultValue = "",
  placeholder,
  className,
  inputClassName,
  label,
  labelClassName,
  icon,
}: {
  name: string;
  defaultValue?: string;
  placeholder: string;
  className?: string;
  inputClassName?: string;
  label: string;
  labelClassName?: string;
  /** A rendered icon element (components can't be passed from server to client). */
  icon?: ReactNode;
}) {
  const id = useId();
  const listId = `${id}-list`;
  const [value, setValue] = useState(defaultValue);
  const [places, setPlaces] = useState<Place[]>([]);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const requestId = useRef(0);
  const typed = useRef(false);

  useEffect(() => {
    if (!typed.current) return;
    const q = value.trim();
    const current = ++requestId.current;
    if (q.length < 2) {
      const t = setTimeout(() => current === requestId.current && setPlaces([]), 0);
      return () => clearTimeout(t);
    }
    const timer = setTimeout(async () => {
      try {
        const res = await fetch(`/api/places?q=${encodeURIComponent(q)}`);
        const json = (await res.json()) as { places?: Place[] };
        if (current === requestId.current) {
          setPlaces(json.places ?? []);
          setActive(-1);
        }
      } catch {
        if (current === requestId.current) setPlaces([]);
      }
    }, 180);
    return () => clearTimeout(timer);
  }, [value]);

  const showList = open && places.length > 0;

  function choose(place: Place) {
    setValue(place.label);
    setOpen(false);
    setPlaces([]);
  }

  return (
    <label htmlFor={id} className={cn("relative", className)}>
      <span className={labelClassName}>
        {icon} {label}
      </span>
      <input
        id={id}
        name={name}
        type="text"
        role="combobox"
        aria-expanded={showList}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={showList && active >= 0 ? `${id}-opt-${active}` : undefined}
        autoComplete="off"
        maxLength={100}
        placeholder={placeholder}
        value={value}
        onChange={(e) => {
          typed.current = true;
          setValue(e.target.value);
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
        onBlur={() => setTimeout(() => setOpen(false), 150)}
        onKeyDown={(e) => {
          if (!showList) return;
          if (e.key === "ArrowDown") {
            e.preventDefault();
            setActive((a) => Math.min(a + 1, places.length - 1));
          } else if (e.key === "ArrowUp") {
            e.preventDefault();
            setActive((a) => Math.max(a - 1, -1));
          } else if (e.key === "Enter" && active >= 0) {
            e.preventDefault();
            choose(places[active]);
          } else if (e.key === "Escape") {
            setOpen(false);
          }
        }}
        className={inputClassName}
      />
      <ul
        id={listId}
        role="listbox"
        aria-label={`${label} suggestions`}
        hidden={!showList}
        className="absolute top-full right-0 left-0 z-40 mt-1 max-h-72 overflow-auto rounded-xl border bg-white p-1 text-left text-foreground shadow-xl"
      >
        {places.map((p, i) => {
          const PlaceIcon = p.kind === "country" ? GlobeIcon : MapPinIcon;
          return (
            <li
              key={p.label}
              id={`${id}-opt-${i}`}
              role="option"
              aria-selected={i === active}
              onMouseDown={(e) => {
                e.preventDefault();
                choose(p);
              }}
              onMouseEnter={() => setActive(i)}
              className={cn(
                "flex cursor-pointer items-center gap-2 rounded-lg px-3 py-2 text-sm",
                i === active ? "bg-sky-mist text-navy" : "",
              )}
            >
              <PlaceIcon className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
              <span className="truncate">{p.label}</span>
              {p.kind === "country" && (
                <span className="ml-auto text-xs text-muted-foreground">All cities</span>
              )}
            </li>
          );
        })}
      </ul>
    </label>
  );
}
