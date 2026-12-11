import "server-only";
import { env } from "@/env";
import { devMailboxSender, resendSender, type EmailSender } from "./send";

/** Resend in production, the /dev/mailbox otherwise (when no API key is set). */
export function getEmailSender(): EmailSender {
  return env.RESEND_API_KEY ? resendSender(env.RESEND_API_KEY, env.EMAIL_FROM) : devMailboxSender();
}
