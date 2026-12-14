"use client";

import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";
import { publicPage, safeReferrer, type PublicPage } from "@/lib/analytics";
import { sendPageView, stopAnalytics } from "@/lib/google-tag";
import { MEASUREMENT_ID, readConsent, useConsent } from "./consent-store";

const SITE_ORIGIN = new URL(process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000").origin;

/** Reports public pages to Google Analytics, only while the visitor allows it. */
export function GoogleAnalytics() {
  const pathname = usePathname();
  const consent = useConsent();
  const sentFor = useRef<string | null>(null);
  const previous = useRef<PublicPage | null>(null);
  const visited = useRef(false);

  useEffect(() => {
    if (!MEASUREMENT_ID || consent === "loading") return;
    if (consent !== "granted") {
      stopAnalytics(MEASUREMENT_ID);
      sentFor.current = null;
      previous.current = null;
      return;
    }
    // Only the real address: copies of the site (preview deployments) don't count.
    if (window.location.origin !== SITE_ORIGIN) return;
    if (sentFor.current === pathname) return;
    sentFor.current = pathname;

    const page = publicPage(pathname);
    if (page && readConsent() === "granted") {
      sendPageView(MEASUREMENT_ID, {
        location: SITE_ORIGIN + page.path,
        title: page.title,
        // document.referrer describes only the first page opened, not later ones.
        referrer: safeReferrer(
          SITE_ORIGIN,
          previous.current,
          visited.current ? "" : document.referrer,
        ),
      });
    }
    previous.current = page;
    visited.current = true;
  }, [pathname, consent]);

  return null;
}
