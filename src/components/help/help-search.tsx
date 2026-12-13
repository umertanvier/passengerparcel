"use client";

import { useEffect, useId, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import Link from "next/link";
import { ArrowDownIcon, ArrowRightIcon, SearchIcon, XIcon } from "lucide-react";
import type { HelpSearchEntry } from "@/content/travel-help";
import { searchHelp } from "@/lib/help-search";

const SHOWN = 5;

const NONE: readonly HelpSearchEntry[] = [];
let guides = NONE;
const listeners = new Set<() => void>();
const subscribe = (onChange: () => void) => {
  listeners.add(onChange);
  return () => void listeners.delete(onChange);
};

/**
 * Adds the guides once they arrive from the database. Separate from the search
 * box so it can be used straight away and never resets while someone types.
 */
export function HelpSearchGuides({ entries }: { entries: readonly HelpSearchEntry[] }) {
  useEffect(() => {
    guides = entries;
    listeners.forEach((l) => l());
  }, [entries]);
  return null;
}

/** Opens the folded tip (a <details>) that an in-page link points at. */
function unfold(hash: string) {
  const el = hash.length > 1 ? document.getElementById(decodeURIComponent(hash.slice(1))) : null;
  const details = el?.closest("details");
  if (details) details.open = true;
}

/**
 * Searches everything on the page plus the guides, as you type. Results take
 * the place of the quick links (`children`) while there's something typed.
 */
export function HelpSearch({
  entries,
  popular,
  children,
}: {
  entries: readonly HelpSearchEntry[];
  popular: readonly string[];
  children: ReactNode;
}) {
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const [query, setQuery] = useState("");
  const [all, setAll] = useState(false);
  const guideEntries = useSyncExternalStore(
    subscribe,
    () => guides,
    () => NONE,
  );

  useEffect(() => {
    const onHash = () => unfold(window.location.hash);
    onHash();
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);

  const search = (q: string) => {
    setQuery(q);
    setAll(false);
  };
  const searching = query.trim().length > 1;
  const results = searching ? searchHelp([...entries, ...guideEntries], query) : [];
  const shown = all ? results : results.slice(0, SHOWN);

  return (
    <div>
      <form
        role="search"
        aria-label="Travel help"
        onSubmit={(e) => {
          e.preventDefault();
          // Enter opens the best match, as a search box is expected to.
          list.current?.querySelector("a")?.click();
        }}
        className="relative"
      >
        <label htmlFor={id} className="sr-only">
          What do you need help with?
        </label>
        <SearchIcon
          aria-hidden="true"
          className="pointer-events-none absolute top-1/2 left-4 size-5 -translate-y-1/2 text-navy/60 sm:left-5"
        />
        <input
          ref={input}
          id={id}
          type="search"
          value={query}
          onChange={(e) => search(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Escape" && query) {
              e.preventDefault();
              search("");
            }
          }}
          placeholder="What do you need help with?"
          autoComplete="off"
          enterKeyHint="go"
          className="h-16 w-full rounded-2xl border-0 bg-white pr-3 pl-12 text-base text-navy shadow-[0_24px_60px_-20px_rgba(0,0,0,0.6)] outline-none placeholder:text-navy/60 focus-visible:ring-4 focus-visible:ring-sky/60 sm:pr-14 sm:pl-14 sm:text-lg [&::-webkit-search-cancel-button]:hidden"
        />
        {query && (
          <button
            type="button"
            aria-label="Clear search"
            onClick={() => {
              search("");
              input.current?.focus();
            }}
            className="absolute top-1/2 right-3 grid size-11 -translate-y-1/2 place-items-center rounded-full text-navy/70 transition-colors hover:bg-sky-mist hover:text-navy"
          >
            <XIcon aria-hidden="true" className="size-5" />
          </button>
        )}
      </form>

      <p role="status" className="sr-only">
        {searching &&
          (results.length
            ? `${results.length} ${results.length === 1 ? "result" : "results"}`
            : "No results")}
      </p>

      {!searching ? (
        children
      ) : results.length ? (
        <div className="mt-5">
          <ul ref={list} className="divide-y divide-white/15 border-y border-white/15">
            {shown.map((r) => (
              <li key={r.href}>
                <Link
                  href={r.href}
                  onClick={() => r.href.startsWith("#") && unfold(r.href)}
                  className="group/r flex items-center gap-4 py-3.5"
                >
                  <span className="min-w-0 flex-1">
                    <span className="block text-base font-semibold text-white group-hover/r:text-sky">
                      {r.title}
                    </span>
                    <span className="mt-0.5 block truncate text-sm text-white/75">
                      {r.section}: {r.summary}
                    </span>
                  </span>
                  <GoIcon href={r.href} />
                </Link>
              </li>
            ))}
          </ul>
          {results.length > shown.length && (
            <button
              type="button"
              onClick={() => setAll(true)}
              className="mt-2 inline-flex min-h-11 items-center text-sm font-semibold text-white underline decoration-sky decoration-2 underline-offset-4 hover:text-sky"
            >
              Show all {results.length} results
            </button>
          )}
        </div>
      ) : (
        <div className="mt-6 text-white/85">
          <p>
            Nothing here matches “{query.trim()}”. Try a shorter word, or{" "}
            <Link
              href="/contact"
              className="font-semibold text-white underline decoration-sky decoration-2 underline-offset-4"
            >
              ask us
            </Link>
            .
          </p>
          <ul className="mt-4 flex flex-wrap gap-x-6 gap-y-1">
            {popular.map((p) => (
              <li key={p}>
                <button
                  type="button"
                  onClick={() => {
                    search(p);
                    input.current?.focus();
                  }}
                  className="min-h-11 text-sm font-semibold text-sky hover:text-white"
                >
                  {p}
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

/** Down for a place on this page, right for another page. */
function GoIcon({ href }: { href: string }) {
  const Icon = href.startsWith("#") ? ArrowDownIcon : ArrowRightIcon;
  return <Icon aria-hidden="true" className="size-4 shrink-0 text-sky" />;
}
