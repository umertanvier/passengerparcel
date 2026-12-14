"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";
import { publicPage, type ConsentChoice } from "@/lib/analytics";
import {
  MEASUREMENT_ID,
  saveConsent,
  setSettingsOpen,
  useConsent,
  useSettingsOpen,
} from "./consent-store";

const SETTINGS_ID = "cookie-settings";

// One style for both, so neither answer stands out.
const choiceClass =
  "h-11 flex-1 rounded-xl border border-navy bg-white px-5 text-sm font-semibold text-navy transition-colors hover:bg-sky-mist focus-visible:ring-3 focus-visible:ring-sky/50 focus-visible:outline-none sm:min-w-32 sm:flex-none";

/**
 * Asks once, on public pages, before any analytics loads. It doesn't block the
 * page: until someone answers, the answer is no.
 */
export function CookieConsent() {
  const pathname = usePathname();
  const consent = useConsent();
  const open = useSettingsOpen();
  const panel = useRef<HTMLElement>(null);

  useEffect(() => {
    if (open) panel.current?.focus();
  }, [open]);

  if (!MEASUREMENT_ID || consent === "loading") return null;
  if (!open && (consent !== null || !publicPage(pathname))) return null;

  function finish(choice?: ConsentChoice) {
    if (choice) saveConsent(choice);
    else setSettingsOpen(false);
    if (open) document.getElementById(SETTINGS_ID)?.focus();
  }

  return (
    <section
      ref={panel}
      tabIndex={-1}
      aria-labelledby="cookie-consent-title"
      onKeyDown={(e) => {
        if (open && e.key === "Escape") finish();
      }}
      className="fixed inset-x-3 bottom-3 z-40 mx-auto max-h-[85dvh] max-w-3xl overflow-y-auto rounded-2xl border bg-white p-5 text-foreground shadow-2xl outline-none sm:p-6"
    >
      <h2 id="cookie-consent-title" className="text-base font-semibold text-navy">
        Can we use analytics cookies?
      </h2>
      <p className="mt-2 text-sm leading-6 text-muted-foreground">
        Google Analytics would tell us which public pages people read. We never send it what you
        type, your account details or your private pages. The website works the same either way. See
        our{" "}
        <Link href="/legal/cookies" className="font-medium text-sky-ink underline">
          Cookie Policy
        </Link>
        .
      </p>
      {consent !== null && (
        <p className="mt-2 text-sm font-medium text-navy">
          {consent === "granted"
            ? "You accepted analytics cookies."
            : "You rejected analytics cookies."}
        </p>
      )}
      <div className="mt-4 flex flex-wrap gap-3">
        <button type="button" className={choiceClass} onClick={() => finish("denied")}>
          Reject
        </button>
        <button type="button" className={choiceClass} onClick={() => finish("granted")}>
          Accept
        </button>
        {open && (
          <button
            type="button"
            className="h-11 px-3 text-sm font-medium text-muted-foreground underline underline-offset-2 hover:text-navy"
            onClick={() => finish()}
          >
            Close without changing
          </button>
        )}
      </div>
    </section>
  );
}

/** Footer link to change the answer later. Hidden when analytics isn't set up. */
export function CookieSettingsButton({ className }: { className?: string }) {
  if (!MEASUREMENT_ID) return null;
  return (
    <button
      type="button"
      id={SETTINGS_ID}
      className={className}
      onClick={() => setSettingsOpen(true)}
    >
      Cookie settings
    </button>
  );
}
