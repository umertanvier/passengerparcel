"use client";

import { useEffect, useState, type ReactNode } from "react";

/**
 * The sticky header's surface. At the top of the page it is a deep-navy band
 * that runs into the dark page heroes; once the page scrolls it turns slightly
 * translucent and lifts off the content with a shadow and a sky hairline.
 *
 * The height never changes, so scrolling causes no layout shift. The only
 * script is one passive scroll listener that flips a data attribute; the
 * header's links are server-rendered children.
 */
export function HeaderFrame({ children }: { children: ReactNode }) {
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const update = () => setScrolled(window.scrollY > 8);
    update();
    window.addEventListener("scroll", update, { passive: true });
    return () => window.removeEventListener("scroll", update);
  }, []);

  return (
    <header
      data-scrolled={scrolled ? "" : undefined}
      className="group/header sticky top-0 isolate z-40 text-white"
    >
      {/* Base: solid navy at the top, a touch translucent once scrolled. */}
      <div
        aria-hidden="true"
        className="absolute inset-0 -z-10 bg-navy-deep transition-[background-color,box-shadow] duration-300 ease-out group-data-scrolled/header:bg-navy-deep/92 group-data-scrolled/header:shadow-[0_14px_34px_-18px_rgba(7,20,40,0.75)] group-data-scrolled/header:backdrop-blur-md"
      />
      {/* Light: a soft sky glow behind the brand and a navy sheen across the middle. */}
      <div
        aria-hidden="true"
        className="absolute inset-0 -z-10 overflow-hidden bg-[radial-gradient(38rem_9rem_at_12%_0%,rgba(56,163,224,0.18),transparent_70%),linear-gradient(90deg,transparent,rgba(11,31,58,0.85)_50%,transparent)] transition-opacity duration-300 group-data-scrolled/header:opacity-70"
      />
      {/* Hairline: faint at the top, a sky route line once the header floats. */}
      <div
        aria-hidden="true"
        className="absolute inset-x-0 bottom-0 -z-10 h-px bg-linear-to-r from-transparent via-white/12 to-transparent transition-colors duration-300 group-data-scrolled/header:via-sky/50"
      />
      {children}
    </header>
  );
}
