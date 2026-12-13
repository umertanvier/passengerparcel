"use client";

import { useEffect, useRef } from "react";
import { useActiveSection } from "@/lib/use-active-section";
import { cn } from "@/lib/utils";

/** The page's sections in a bar that stays under the site header. */
export function HelpNav({ sections }: { sections: readonly { id: string; nav: string }[] }) {
  const active = useActiveSection(sections);
  const row = useRef<HTMLUListElement>(null);

  // On narrow screens the bar scrolls sideways: keep the current section in view.
  useEffect(() => {
    const el = row.current;
    const item = el?.children[active] as HTMLElement | undefined;
    if (el && item)
      el.scrollTo({ left: item.offsetLeft - (el.clientWidth - item.offsetWidth) / 2 });
  }, [active]);

  return (
    <nav
      aria-label="Travel help topics"
      className="sticky top-16 z-30 border-b border-navy/12 bg-[#fbfaf7]"
    >
      <ul
        ref={row}
        className="relative mx-auto flex max-w-7xl [scrollbar-width:none] gap-7 overflow-x-auto px-4 sm:px-6 lg:justify-between lg:gap-4 lg:px-8"
      >
        {sections.map((s, i) => (
          <li key={s.id} className="shrink-0">
            <a
              href={`#${s.id}`}
              aria-current={active === i ? "location" : undefined}
              className={cn(
                "flex h-14 items-center border-b-[3px] text-[15px] font-medium -outline-offset-4 transition-colors duration-200",
                active === i
                  ? "border-sky text-navy"
                  : "border-transparent text-navy/70 hover:border-navy/20 hover:text-navy",
              )}
            >
              {s.nav}
            </a>
          </li>
        ))}
      </ul>
    </nav>
  );
}
