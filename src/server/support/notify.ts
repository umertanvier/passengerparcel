import "server-only";
import { env } from "@/env";
import { getEmailSender } from "@/server/email";
import { supportReceivedEmail, supportReplyEmail } from "@/server/email/templates";
import type { ReplyNotice } from "./service";

/**
 * Support emails are a courtesy: everything is also in the customer's account
 * (or behind their private link), so a failed email never fails the request.
 */

export async function notifyTicketReceived(opts: {
  email: string;
  reference: string;
  /** Guests only: their private link. Members get their dashboard page. */
  accessToken: string | null;
}) {
  const base = env.NEXT_PUBLIC_SITE_URL;
  try {
    await getEmailSender()(
      supportReceivedEmail(opts.email, {
        reference: opts.reference,
        url: opts.accessToken
          ? `${base}/contact/ticket/${opts.accessToken}`
          : `${base}/dashboard/support/${opts.reference}`,
      }),
    );
  } catch (err) {
    console.error("[support] confirmation email failed:", err);
  }
}

export async function notifyStaffReply(notice: ReplyNotice) {
  if (!notice.email) return;
  try {
    await getEmailSender()(
      supportReplyEmail(notice.email, {
        reference: notice.reference,
        url: notice.guest
          ? null
          : `${env.NEXT_PUBLIC_SITE_URL}/dashboard/support/${notice.reference}`,
      }),
    );
  } catch (err) {
    console.error("[support] reply email failed:", err);
  }
}
