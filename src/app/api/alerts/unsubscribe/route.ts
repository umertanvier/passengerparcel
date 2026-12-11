import { getDb } from "@/db";
import { unsubscribeSecret } from "@/server/alerts";
import { applyUnsubscribe } from "@/server/alerts/service";
import { verifyUnsubscribe } from "@/server/alerts/tokens";

/**
 * One-click unsubscribe (RFC 8058), used by mail apps' "Unsubscribe" button
 * via the List-Unsubscribe header. People clicking the link in the email go
 * to the /alerts/unsubscribe page instead, which asks first.
 */
export async function POST(request: Request) {
  const token = new URL(request.url).searchParams.get("token") ?? "";
  const target = verifyUnsubscribe(unsubscribeSecret(), token);
  if (!target) return new Response("Invalid link", { status: 400 });
  await applyUnsubscribe(getDb(), target);
  return new Response("Unsubscribed", { status: 200 });
}
