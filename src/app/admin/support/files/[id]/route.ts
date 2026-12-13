import { getDb } from "@/db";
import { getStaff } from "@/server/admin/guard";
import { fileResponse } from "@/server/support/http";
import { getAttachment } from "@/server/support/service";

/** A file from any support ticket, for staff with support:manage. */
export async function GET(_: Request, ctx: RouteContext<"/admin/support/files/[id]">) {
  const staff = await getStaff();
  if (!staff) return fileResponse(null);
  const { id } = await ctx.params;
  return fileResponse(await getAttachment(getDb(), { staffRole: staff.role }, id));
}
