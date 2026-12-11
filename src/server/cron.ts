import "server-only";
import { timingSafeEqual } from "node:crypto";
import { env } from "@/env";

/**
 * Checks `Authorization: Bearer $CRON_SECRET` (sent by Vercel Cron). In local
 * development with no CRON_SECRET set, jobs can be triggered without it so you
 * can run them from the browser.
 */
export function isAuthorisedCronRequest(request: Request) {
  if (!env.CRON_SECRET) return env.APP_ENV === "development";
  const header = request.headers.get("authorization");
  if (!header) return false;
  const expected = Buffer.from(`Bearer ${env.CRON_SECRET}`);
  const given = Buffer.from(header);
  return given.length === expected.length && timingSafeEqual(given, expected);
}
