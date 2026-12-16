import { connection } from "next/server";
import { getDb } from "@/db";
import { env } from "@/env";
import { submitToIndexNow } from "@/lib/indexnow";
import { routeList } from "@/content/guides";
import { isAuthorisedCronRequest } from "@/server/cron";
import { pruneAnalytics } from "@/server/admin/analytics";
import { getPublicListingSlugs } from "@/server/listings/search";
import { runExpiryJob } from "@/server/payments/service";

/**
 * Daily job (vercel.json): expire listings after their departure date,
 * cancel unfinished checkouts and delete analytics past their retention period.
 * Then tell Bing about listings that changed since the last run (production only).
 */
export async function GET(request: Request) {
  await connection();
  if (!isAuthorisedCronRequest(request)) return new Response("Unauthorized", { status: 401 });
  const db = getDb();
  const result = { ...(await runExpiryJob(db)), pruned: await pruneAnalytics(db) };
  return Response.json({ ...result, indexNow: await announceChanges(db) });
}

/** A little over a day, so nothing is missed if a run starts late. */
const SINCE_LAST_RUN = 26 * 3_600_000;

async function announceChanges(db: ReturnType<typeof getDb>) {
  if (env.APP_ENV !== "production") return null;
  const since = Date.now() - SINCE_LAST_RUN;
  const changed = (await getPublicListingSlugs(db)).filter((l) => l.updatedAt.getTime() > since);
  if (changed.length === 0) return { sent: 0, status: null };
  return submitToIndexNow(env.NEXT_PUBLIC_SITE_URL, [
    "/",
    "/explore",
    ...routeList.map((r) => r.path),
    ...changed.map((l) => `/listings/${l.slug}`),
  ]);
}
