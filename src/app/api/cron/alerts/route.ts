import { connection } from "next/server";
import { isAuthorisedCronRequest } from "@/server/cron";
import { getAlertDeps } from "@/server/alerts";
import { runAlertsJob } from "@/server/alerts/service";

/**
 * Every 10 minutes (vercel.json): match listings not yet matched, send
 * instant alerts that haven't gone out, and daily digests that are due.
 */
export async function GET(request: Request) {
  await connection();
  if (!isAuthorisedCronRequest(request)) return new Response("Unauthorized", { status: 401 });
  return Response.json(await runAlertsJob(getAlertDeps()));
}
