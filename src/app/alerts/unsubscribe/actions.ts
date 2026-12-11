"use server";

import { redirect } from "next/navigation";
import { getDb } from "@/db";
import { unsubscribeSecret } from "@/server/alerts";
import { applyUnsubscribe, getUnsubscribeSubject } from "@/server/alerts/service";
import { verifyUnsubscribe } from "@/server/alerts/tokens";

export async function unsubscribeAction(token: string, scope: "search" | "all") {
  const target = verifyUnsubscribe(unsubscribeSecret(), String(token));
  if (!target) redirect("/alerts/unsubscribe?status=invalid");
  const db = getDb();
  if (scope === "all" && target.kind === "search") {
    const subject = await getUnsubscribeSubject(db, target);
    if (subject?.kind === "search")
      await applyUnsubscribe(db, { kind: "user", id: subject.userId });
  } else {
    await applyUnsubscribe(db, target);
  }
  redirect(
    `/alerts/unsubscribe?status=${scope === "all" || target.kind === "user" ? "all" : "one"}`,
  );
}
