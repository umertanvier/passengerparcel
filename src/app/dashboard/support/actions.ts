"use server";

import { refresh } from "next/cache";
import { getDb } from "@/db";
import { getCurrentUser } from "@/server/auth";
import { readFiles } from "@/server/support/http";
import { replyAsCustomer, type SupportResult } from "@/server/support/service";

export async function memberReplyAction(ticketId: string, fd: FormData): Promise<SupportResult> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, error: "Your session has ended. Please sign in again." };
  const res = await replyAsCustomer(
    getDb(),
    { userId: user.id },
    String(ticketId),
    String(fd.get("body") ?? ""),
    await readFiles(fd),
  );
  if (res.ok) refresh();
  return res;
}
