"use server";

import { headers } from "next/headers";
import { DEV_AUTH_SECRET, env } from "@/env";
import { getDb } from "@/db";
import { getCurrentUser } from "@/server/auth";
import { createHelpFeedback, type FeedbackInput } from "@/server/help/service";
import { visitorHash } from "@/server/privacy";

export type FeedbackResult =
  { ok: true } | { ok: false; formError?: string; fieldErrors?: Record<string, string> };

/** "Report outdated information" on Travel Help pages (spec §9.2). */
export async function reportOutdatedAction(input: FeedbackInput): Promise<FeedbackResult> {
  const h = await headers();
  const viewer = await getCurrentUser();
  return createHelpFeedback(
    getDb(),
    {
      targetType: input.targetType,
      targetId: input.targetId ? String(input.targetId) : undefined,
      countryCode: input.countryCode ? String(input.countryCode) : undefined,
      message: String(input.message ?? ""),
      reporterEmail: viewer ? "" : String(input.reporterEmail ?? "").trim(),
    },
    {
      reporterId: viewer?.id ?? null,
      reporterHash: visitorHash(env.BETTER_AUTH_SECRET ?? DEV_AUTH_SECRET, h),
    },
  );
}
