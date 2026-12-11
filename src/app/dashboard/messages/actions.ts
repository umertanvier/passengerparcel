"use server";

import { headers } from "next/headers";
import { refresh } from "next/cache";
import { after } from "next/server";
import { DEV_AUTH_SECRET, env } from "@/env";
import { getDb } from "@/db";
import { getCurrentUser } from "@/server/auth";
import { getEmailSender } from "@/server/email";
import { newMessageEmail } from "@/server/email/templates";
import {
  blockInConversation,
  claimNewMessageEmail,
  reportConversation,
  sendMessage,
  startConversation,
  unblockUser,
  type MessagingResult,
} from "@/server/messaging/service";
import { publicName } from "@/lib/format";
import { visitorHash } from "@/server/privacy";
import { conversation } from "@/db/schema";
import { eq } from "drizzle-orm";

const signedOut = { ok: false, error: "Your session has ended. Please sign in again." } as const;

/** Emails the recipient once per unread streak. Runs after the response; never throws. */
function notify(conversationId: string, recipientId: string, senderName: string) {
  after(async () => {
    try {
      const db = getDb();
      const to = await claimNewMessageEmail(db, conversationId, recipientId);
      if (!to) return;
      const [c] = await db
        .select({ label: conversation.listingLabel })
        .from(conversation)
        .where(eq(conversation.id, conversationId));
      await getEmailSender()(
        newMessageEmail(to.email, {
          recipientName: to.name,
          fromName: publicName(senderName),
          listingLabel: c?.label ?? "your trip",
          url: `${env.NEXT_PUBLIC_SITE_URL}/dashboard/messages/${conversationId}`,
        }),
      );
    } catch (err) {
      console.error("[messages] notification email failed:", err);
    }
  });
}

/** First message about a listing (or a follow-up, if you've messaged before). */
export async function startConversationAction(
  listingId: string,
  body: string,
): Promise<MessagingResult<{ conversationId: string }>> {
  const user = await getCurrentUser();
  if (!user) return signedOut;
  if (!user.emailVerified) return { ok: false, error: "Please confirm your email first." };
  const res = await startConversation(getDb(), {
    userId: user.id,
    listingId: String(listingId),
    body: String(body),
  });
  if (!res.ok) return res;
  notify(res.conversationId, res.recipientId, user.name);
  return { ok: true, conversationId: res.conversationId };
}

export async function sendMessageAction(
  conversationId: string,
  body: string,
): Promise<MessagingResult> {
  const user = await getCurrentUser();
  if (!user) return signedOut;
  const res = await sendMessage(getDb(), {
    userId: user.id,
    conversationId: String(conversationId),
    body: String(body),
  });
  if (!res.ok) return res;
  notify(String(conversationId), res.recipientId, user.name);
  refresh();
  return { ok: true };
}

export async function blockAction(conversationId: string): Promise<MessagingResult> {
  const user = await getCurrentUser();
  if (!user) return signedOut;
  const res = await blockInConversation(getDb(), user.id, String(conversationId));
  if (res.ok) refresh();
  return res;
}

export async function unblockAction(userId: string): Promise<MessagingResult> {
  const user = await getCurrentUser();
  if (!user) return signedOut;
  const res = await unblockUser(getDb(), user.id, String(userId));
  refresh();
  return res;
}

export async function reportConversationAction(input: {
  conversationId: string;
  reason: string;
  details: string;
  alsoBlock: boolean;
}): Promise<MessagingResult> {
  const user = await getCurrentUser();
  if (!user) return signedOut;
  const res = await reportConversation(getDb(), {
    userId: user.id,
    conversationId: String(input.conversationId),
    reason: String(input.reason),
    details: String(input.details ?? "").slice(0, 2000) || undefined,
    alsoBlock: Boolean(input.alsoBlock),
    reporterHash: visitorHash(env.BETTER_AUTH_SECRET ?? DEV_AUTH_SECRET, await headers()),
  });
  if (res.ok) refresh();
  return res;
}
