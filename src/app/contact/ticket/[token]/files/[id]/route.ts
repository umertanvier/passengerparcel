import { getDb } from "@/db";
import { fileResponse } from "@/server/support/http";
import { getAttachment } from "@/server/support/service";

/** A file from a guest's own request: the private link is the key. */
export async function GET(_: Request, ctx: RouteContext<"/contact/ticket/[token]/files/[id]">) {
  const { token, id } = await ctx.params;
  return fileResponse(await getAttachment(getDb(), { token }, id));
}
