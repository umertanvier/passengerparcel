"use server";

import { headers } from "next/headers";
import { DEV_AUTH_SECRET, env } from "@/env";
import { getListingDeps } from "@/server/listings";
import { revealContacts, type RevealResult } from "@/server/listings/contact";
import { clientIp, visitorHash } from "@/server/privacy";
import { verifyTurnstile } from "@/server/turnstile";
import { getDb } from "@/db";
import { getCurrentUser } from "@/server/auth";
import { createReport, type ReportReason } from "@/server/moderation/service";

/**
 * Shows a live listing's contact details on request, never in the page HTML,
 * so they can't be scraped in bulk. Protected by a bot check (when
 * configured) and per-visitor limits.
 */
export async function revealContactAction(
  listingId: string,
  routeLabel: string,
  turnstileToken: string | null,
): Promise<RevealResult> {
  const h = await headers();
  if (env.TURNSTILE_SECRET_KEY) {
    const human = await verifyTurnstile(env.TURNSTILE_SECRET_KEY, turnstileToken, clientIp(h));
    if (!human) {
      return {
        ok: false,
        reason: "rate_limited",
        error: "We couldn’t confirm you’re not a bot. Please try again.",
      };
    }
  }
  return revealContacts(getListingDeps(), {
    listingId: String(listingId),
    routeLabel: String(routeLabel).slice(0, 120),
    viewerHash: visitorHash(env.BETTER_AUTH_SECRET ?? DEV_AUTH_SECRET, h),
  });
}

export type ReportResult =
  | { ok: true; autoHeld: boolean }
  | { ok: false; formError?: string; fieldErrors?: Record<string, string> };

/** A visitor reports a listing or the person who posted it. */
export async function reportListingAction(input: {
  listingId: string;
  about: string;
  reason: string;
  details: string;
  reporterEmail: string;
}): Promise<ReportResult> {
  const h = await headers();
  const viewer = await getCurrentUser();
  const res = await createReport(
    getDb(),
    {
      listingId: String(input.listingId),
      about: input.about as "listing" | "user",
      reason: input.reason as ReportReason,
      details: String(input.details ?? "").trim() || undefined,
      reporterEmail: viewer ? "" : String(input.reporterEmail ?? "").trim(),
    },
    {
      reporterId: viewer?.id ?? null,
      reporterHash: visitorHash(env.BETTER_AUTH_SECRET ?? DEV_AUTH_SECRET, h),
    },
  );
  return res.ok ? { ok: true, autoHeld: res.data.autoHeld } : res;
}
