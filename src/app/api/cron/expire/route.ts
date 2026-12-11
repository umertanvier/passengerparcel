import { connection } from "next/server";
import { getDb } from "@/db";
import { isAuthorisedCronRequest } from "@/server/cron";
import { pruneAnalytics } from "@/server/admin/analytics";
import { runExpiryJob } from "@/server/payments/service";

/**
 * Hourly job (vercel.json): expire listings after their departure date,
 * cancel unfinished checkouts and delete analytics past their retention period.
 */
export async function GET(request: Request) {
  await connection();
  if (!isAuthorisedCronRequest(request)) return new Response("Unauthorized", { status: 401 });
  const db = getDb();
  return Response.json({ ...(await runExpiryJob(db)), pruned: await pruneAnalytics(db) });
}
