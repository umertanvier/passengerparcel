import type { EmailMessage } from "./templates";

export type StoredEmail = EmailMessage & { id: string; sentAt: string };

export type EmailSender = (message: EmailMessage) => Promise<void>;

/**
 * Development mailbox: an in-memory list of sent emails, shown at
 * /dev/mailbox. Lets you test verification and password-reset flows without
 * an email provider. Never used when APP_ENV=production.
 */
const globalForMail = globalThis as unknown as { __devMailbox?: StoredEmail[] };

export function devMailbox(): StoredEmail[] {
  globalForMail.__devMailbox ??= [];
  return globalForMail.__devMailbox;
}

export function storeInDevMailbox(message: EmailMessage) {
  const box = devMailbox();
  box.unshift({ ...message, id: crypto.randomUUID(), sentAt: new Date().toISOString() });
  box.length = Math.min(box.length, 50);
}

/** Sends through the Resend HTTP API. No SDK needed. */
export function resendSender(apiKey: string, from: string): EmailSender {
  return async (message) => {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        from,
        to: [message.to],
        subject: message.subject,
        html: message.html,
        text: message.text,
        ...(message.headers ? { headers: message.headers } : {}),
      }),
    });
    if (!res.ok) {
      // Don't log the message body: it contains one-time links.
      throw new Error(`Email delivery failed (${res.status})`);
    }
  };
}

export function devMailboxSender(): EmailSender {
  return async (message) => {
    storeInDevMailbox(message);
    console.info(`[dev-mailbox] "${message.subject}" → ${message.to} (open /dev/mailbox)`);
  };
}
