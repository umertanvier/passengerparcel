import { getDb } from "@/db";
import { getCurrentUser } from "@/server/auth";
import { fileResponse } from "@/server/support/http";
import { getAttachment } from "@/server/support/service";

/** A file from one of the member's own support requests. */
export async function GET(_: Request, ctx: RouteContext<"/dashboard/support/files/[id]">) {
  const user = await getCurrentUser();
  if (!user) return fileResponse(null);
  const { id } = await ctx.params;
  return fileResponse(await getAttachment(getDb(), { userId: user.id }, id));
}
