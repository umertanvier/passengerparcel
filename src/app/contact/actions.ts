"use server";

import { headers } from "next/headers";
import { refresh } from "next/cache";
import { after } from "next/server";
import { DEV_AUTH_SECRET, env } from "@/env";
import { getDb } from "@/db";
import { getCurrentUser } from "@/server/auth";
import { clientIp, visitorHash } from "@/server/privacy";
import { readFiles } from "@/server/support/http";
import { notifyTicketReceived } from "@/server/support/notify";
import { createTicket, replyAsCustomer, type SupportResult } from "@/server/support/service";
import { verifyTurnstile } from "@/server/turnstile";

const text = (fd: FormData, key: string) => String(fd.get(key) ?? "");

/** Opens a support ticket, for a member or for someone who isn't signed in. */
export async function createTicketAction(
  fd: FormData,
): Promise<SupportResult<{ reference: string; href: string; emailed: string }>> {
  const user = await getCurrentUser();
  // The form was filled in while signed in, but the session has since ended.
  if (!user && text(fd, "as") === "member") {
    return { ok: false, error: "Your session has ended. Sign in again in another tab, then send." };
  }
  const h = await headers();
  if (!user && env.TURNSTILE_SECRET_KEY) {
    const human = await verifyTurnstile(
      env.TURNSTILE_SECRET_KEY,
      text(fd, "turnstile") || null,
      clientIp(h),
    );
    if (!human) {
      return { ok: false, error: "Please complete the “I’m human” check, then send again." };
    }
  }
  const email = user?.email ?? text(fd, "email").trim();
  const res = await createTicket(
    getDb(),
    user
      ? { kind: "member", userId: user.id }
      : {
          kind: "guest",
          name: text(fd, "name"),
          email,
          visitorHash: visitorHash(env.BETTER_AUTH_SECRET ?? DEV_AUTH_SECRET, h),
        },
    {
      category: text(fd, "category"),
      subject: text(fd, "subject"),
      message: text(fd, "message"),
    },
    await readFiles(fd),
  );
  if (!res.ok) return res;
  if (!res.repeat) {
    after(() =>
      notifyTicketReceived({ email, reference: res.reference, accessToken: res.accessToken }),
    );
  }
  return {
    ok: true,
    reference: res.reference,
    emailed: email,
    href: res.accessToken
      ? `/contact/ticket/${res.accessToken}`
      : `/dashboard/support/${res.reference}`,
  };
}

/** A guest's follow-up, from their private link. */
export async function guestReplyAction(
  token: string,
  ticketId: string,
  fd: FormData,
): Promise<SupportResult> {
  const res = await replyAsCustomer(
    getDb(),
    { token: String(token) },
    String(ticketId),
    text(fd, "body"),
    await readFiles(fd),
  );
  if (res.ok) refresh();
  return res;
}
