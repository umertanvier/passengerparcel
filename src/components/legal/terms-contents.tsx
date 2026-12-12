"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowUpIcon, ChevronDownIcon } from "lucide-react";
import { cn } from "@/lib/utils";

export type TermsSectionLink = { id: string; title: string };

const twoDigits = (n: number) => String(n).padStart(2, "0");

/**
 * Contents of the Terms, drawn as a route with one stop per section: a sticky
 * rail on desktop, a folding bar under the site header on smaller screens.
 * The entries are ordinary in-page links; script only marks the current stop.
 */
export function TermsContents({ sections }: { sections: readonly TermsSectionLink[] }) {
  const active = useActiveSection(sections);

  return (
    <>
      <FoldingContents sections={sections} active={active} />

      <div className="hidden lg:block">
        <nav
          aria-label="Terms contents"
          className="sticky top-16 max-h-[calc(100dvh-4rem)] overflow-y-auto py-12 pr-2 pl-1.5"
        >
          <p className="font-heading text-base font-bold text-navy">In this document</p>
          <ol className="relative mt-4">
            {/* The route, and how much of it has been read. */}
            <li
              aria-hidden="true"
              role="presentation"
              className="absolute top-5 bottom-5 left-[7px] w-px bg-navy/15"
            >
              <span
                className="block h-full w-px origin-top bg-sky transition-transform duration-500 ease-out"
                style={{ transform: `scaleY(${Math.max(active, 0) / (sections.length - 1)})` }}
              />
            </li>
            {sections.map((s, i) => {
              const current = active === i;
              const passed = i < active;
              return (
                <li key={s.id}>
                  <a
                    href={`#${s.id}`}
                    aria-current={current ? "location" : undefined}
                    className={cn(
                      "group/stop relative flex min-h-10 items-center gap-4 rounded-md py-1.5 text-sm leading-5 transition-colors duration-200",
                      current ? "font-semibold text-navy" : "text-muted-foreground hover:text-navy",
                    )}
                  >
                    <span
                      aria-hidden="true"
                      className={cn(
                        "grid size-[15px] shrink-0 place-items-center rounded-full border-2 bg-[#fbfaf7] transition-[border-color,box-shadow] duration-300",
                        current && "border-navy shadow-[0_0_0_4px_rgba(56,163,224,0.2)]",
                        passed && "border-sky",
                        !current && !passed && "border-navy/25 group-hover/stop:border-sky",
                      )}
                    >
                      <span
                        className={cn(
                          "size-[5px] rounded-full transition-colors duration-300",
                          current && "bg-navy",
                          passed && "bg-sky",
                        )}
                      />
                    </span>
                    {s.title}
                  </a>
                </li>
              );
            })}
          </ol>
          <a
            href="#top"
            className={cn(
              "group/up mt-4 inline-flex min-h-10 items-center gap-2 text-sm font-medium text-sky-ink transition-[opacity,visibility] duration-300",
              active < 1 && "invisible opacity-0",
            )}
          >
            <ArrowUpIcon
              aria-hidden="true"
              className="size-4 transition-transform duration-200 group-hover/up:-translate-y-0.5"
            />
            Back to top
          </a>
        </nav>
      </div>
    </>
  );
}

/** Phones and tablets: shows the current section, and opens into the full list. */
function FoldingContents({
  sections,
  active,
}: {
  sections: readonly TermsSectionLink[];
  active: number;
}) {
  const details = useRef<HTMLDetailsElement>(null);
  const current = Math.max(active, 0);

  // <details> doesn't close on Escape or an outside tap by itself.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = details.current;
      if (e.key !== "Escape" || !el?.open) return;
      el.open = false;
      el.querySelector("summary")?.focus();
    };
    const onPointer = (e: PointerEvent) => {
      const el = details.current;
      if (el?.open && !el.contains(e.target as Node)) el.open = false;
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onPointer);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onPointer);
    };
  }, []);

  return (
    <details
      ref={details}
      className="group/toc sticky top-16 z-30 -mx-4 border-b border-navy/12 bg-[#fbfaf7] sm:-mx-6 lg:hidden"
    >
      <summary className="flex min-h-14 cursor-pointer list-none items-center gap-3 px-4 -outline-offset-2 sm:px-6 [&::-webkit-details-marker]:hidden">
        <span className="font-heading text-sm font-bold text-sky-ink">
          {twoDigits(current + 1)}
        </span>
        <span className="min-w-0 flex-1 truncate text-sm font-semibold text-navy">
          {sections[current].title}
        </span>
        <span className="text-sm text-muted-foreground">Contents</span>
        <ChevronDownIcon
          aria-hidden="true"
          className="size-4 text-navy transition-transform duration-200 group-open/toc:rotate-180"
        />
        <span
          aria-hidden="true"
          className="absolute inset-x-0 top-full h-0.5 origin-left bg-sky transition-transform duration-300"
          style={{ transform: `scaleX(${(active + 1) / sections.length})` }}
        />
      </summary>
      <nav
        aria-label="Terms contents"
        className="absolute inset-x-0 top-full max-h-[calc(100dvh-8rem)] overflow-y-auto border-y border-navy/12 bg-[#fbfaf7] px-4 py-3 shadow-[0_24px_40px_-24px_rgba(7,20,40,0.45)] sm:px-6"
      >
        <ol>
          {sections.map((s, i) => (
            <li key={s.id}>
              <a
                href={`#${s.id}`}
                aria-current={active === i ? "location" : undefined}
                onClick={() => {
                  if (details.current) details.current.open = false;
                }}
                className={cn(
                  "flex min-h-11 items-center gap-4 text-[15px]",
                  active === i ? "font-semibold text-navy" : "text-muted-foreground",
                )}
              >
                <span
                  aria-hidden="true"
                  className="w-6 font-heading text-sm font-bold text-sky-ink"
                >
                  {twoDigits(i + 1)}
                </span>
                {s.title}
              </a>
            </li>
          ))}
        </ol>
      </nav>
    </details>
  );
}

/** Index of the last section that has passed the reading line; -1 above the first. */
function useActiveSection(sections: readonly TermsSectionLink[]) {
  const [active, setActive] = useState(-1);

  useEffect(() => {
    const els = sections.map((s) => document.getElementById(s.id));
    let frame = 0;
    const update = () => {
      frame = 0;
      const line = Math.min(window.innerHeight * 0.35, 260);
      let index = -1;
      els.forEach((el, i) => {
        if (el && el.getBoundingClientRect().top <= line) index = i;
      });
      setActive(index);
    };
    const schedule = () => {
      frame ||= requestAnimationFrame(update);
    };
    schedule();
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
    };
  }, [sections]);

  return active;
}
