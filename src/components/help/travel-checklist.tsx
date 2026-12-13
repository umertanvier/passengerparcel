"use client";

import { useSyncExternalStore } from "react";
import { CheckIcon } from "lucide-react";
import type { HelpTopic } from "@/content/travel-help";
import { cn } from "@/lib/utils";

const KEY = "travel-checklist";
const listeners = new Set<() => void>();
/** Used when the browser blocks storage: ticks then last until the page is closed. */
let memory = "";

function read() {
  try {
    return localStorage.getItem(KEY) ?? memory;
  } catch {
    return memory;
  }
}

function write(ticked: string[]) {
  memory = JSON.stringify(ticked);
  try {
    if (ticked.length) localStorage.setItem(KEY, memory);
    else localStorage.removeItem(KEY);
  } catch {
    // Storage is blocked or full: `memory` still holds the ticks.
  }
  listeners.forEach((l) => l());
}

function subscribe(onChange: () => void) {
  listeners.add(onChange);
  window.addEventListener("storage", onChange);
  return () => {
    listeners.delete(onChange);
    window.removeEventListener("storage", onChange);
  };
}

function parse(raw: string): string[] {
  try {
    const v: unknown = JSON.parse(raw);
    return Array.isArray(v) ? v.filter((x) => typeof x === "string") : [];
  } catch {
    return [];
  }
}

/** A packing and preparation list to tick off. Ticks stay on this device. */
export function TravelChecklist({ groups }: { groups: readonly HelpTopic[] }) {
  const raw = useSyncExternalStore(subscribe, read, () => "");
  const keys = groups.flatMap((g) => g.points.map((_, i) => `${g.id}-${i}`));
  const saved = parse(raw);
  const ticked = new Set(keys.filter((k) => saved.includes(k)));
  const left = keys.length - ticked.size;

  const toggle = (key: string) =>
    write(keys.filter((k) => (k === key ? !ticked.has(k) : ticked.has(k))));

  return (
    <div>
      <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
        <p role="status" className="font-heading text-2xl font-bold tracking-[-0.02em] text-navy">
          {left === 0
            ? "All done. Have a good journey."
            : ticked.size === 0
              ? `${keys.length} things to tick off`
              : `${left} left to do`}
        </p>
        <button
          type="button"
          onClick={() => write([])}
          disabled={ticked.size === 0}
          className="min-h-11 text-sm font-semibold text-sky-ink underline-offset-4 hover:underline disabled:invisible"
        >
          Start again
        </button>
      </div>
      <div aria-hidden="true" className="mt-2 h-1 overflow-clip bg-navy/10">
        <div
          className="h-full origin-left bg-sky transition-transform duration-500 ease-out"
          style={{ transform: `scaleX(${ticked.size / keys.length})` }}
        />
      </div>

      {groups.map((g) => (
        <fieldset
          key={g.id}
          id={g.id}
          className="scroll-mt-36 border-b border-navy/15 py-9 last:border-0 last:pb-0"
        >
          <legend className="sr-only">{g.title}</legend>
          <h3 className="text-2xl font-bold tracking-[-0.025em]">{g.title}</h3>
          <p className="mt-1.5 text-base leading-7 text-navy/80">{g.summary}</p>
          <ul className="mt-4">
            {g.points.map((point, i) => {
              const key = `${g.id}-${i}`;
              const done = ticked.has(key);
              return (
                <li key={key}>
                  <label className="group/c -mx-3 flex cursor-pointer items-start gap-4 rounded-lg px-3 py-2.5 transition-colors hover:bg-sky-mist">
                    <input
                      type="checkbox"
                      checked={done}
                      onChange={() => toggle(key)}
                      className="peer sr-only"
                    />
                    <span
                      aria-hidden="true"
                      className={cn(
                        "mt-0.5 grid size-6 shrink-0 place-items-center rounded-md border-2 transition-colors peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-sky",
                        done
                          ? "border-navy bg-navy text-white"
                          : "border-navy/50 bg-white group-hover/c:border-navy",
                      )}
                    >
                      {done && <CheckIcon className="size-4" strokeWidth={3} />}
                    </span>
                    <span
                      className={cn(
                        "text-base leading-7 transition-colors",
                        done ? "text-navy/65 line-through decoration-navy/40" : "text-navy",
                      )}
                    >
                      {point}
                    </span>
                  </label>
                </li>
              );
            })}
          </ul>
        </fieldset>
      ))}
      <p className="mt-6 text-sm leading-6 text-muted-foreground">
        Your ticks are saved on this device only.
      </p>
    </div>
  );
}
