import { connection as atRequestTime } from "next/server";
import { sql } from "drizzle-orm";
import { getConnection } from "@/db";

/** Liveness + database check for uptime monitoring. Never cached. */
export async function GET() {
  await atRequestTime();
  try {
    const conn = getConnection();
    await conn.db.execute(sql`select 1`);
    return Response.json({ status: "ok", database: conn.driver });
  } catch {
    return Response.json({ status: "error", database: "unreachable" }, { status: 503 });
  }
}
