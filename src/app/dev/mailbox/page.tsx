import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { InboxIcon } from "lucide-react";
import { env } from "@/env";
import { devMailbox } from "@/server/email/send";
import { devTexts } from "@/server/phone/sms";

export const metadata: Metadata = { title: "Dev mailbox", robots: { index: false } };

/**
 * Development-only inbox showing emails the app "sent" while no email
 * provider is configured. Returns 404 in production or once Resend is set up.
 */
export default function DevMailboxPage() {
  return (
    <div className="mx-auto w-full max-w-4xl px-4 py-12 sm:px-6">
      <div className="mb-8 rounded-2xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950">
        <strong>Development tool.</strong> Emails appear here because no email provider is
        configured. This page doesn’t exist in production. Refresh to see new emails.
      </div>
      <h1 className="text-3xl font-bold text-navy">Dev mailbox</h1>
      <Suspense fallback={<p className="mt-6 text-muted-foreground">Loading…</p>}>
        <Messages />
      </Suspense>
    </div>
  );
}

async function Messages() {
  await connection();
  if (env.APP_ENV === "production" || env.RESEND_API_KEY) notFound();
  const messages = devMailbox();
  const texts = env.TWILIO_VERIFY_SERVICE_SID ? [] : devTexts();
  return (
    <>
      {texts.length > 0 && (
        <section aria-labelledby="texts" className="mt-8">
          <h2 id="texts" className="text-xl font-semibold text-navy">
            Text messages
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Verification codes appear here because Twilio Verify isn’t configured.
          </p>
          <ul className="mt-4 space-y-3">
            {texts.map((t) => (
              <li key={t.id} className="rounded-2xl border bg-white p-4 text-sm">
                <p className="text-muted-foreground">
                  To {t.to} · {new Date(t.sentAt).toLocaleString("en-GB", { timeZone: "UTC" })} UTC
                </p>
                <p className="mt-1 font-medium text-navy">{t.body}</p>
              </li>
            ))}
          </ul>
        </section>
      )}
      <Emails messages={messages} />
    </>
  );
}

function Emails({ messages }: { messages: ReturnType<typeof devMailbox> }) {
  if (messages.length === 0) {
    return (
      <div className="mt-8 flex flex-col items-center rounded-3xl border border-dashed p-12 text-center text-muted-foreground">
        <InboxIcon className="mb-3 size-8" aria-hidden="true" />
        No emails yet. Register an account to send one.
      </div>
    );
  }

  return (
    <ul className="mt-8 space-y-6">
      {messages.map((m) => (
        <li key={m.id} className="overflow-hidden rounded-2xl border">
          <div className="border-b bg-muted px-5 py-3 text-sm">
            <p className="font-semibold text-navy">{m.subject}</p>
            <p className="text-muted-foreground">
              To {m.to} · {new Date(m.sentAt).toLocaleString("en-GB", { timeZone: "UTC" })} UTC
            </p>
          </div>
          <iframe
            title={m.subject}
            srcDoc={`<base target="_top">${m.html}`}
            sandbox="allow-top-navigation-by-user-activation allow-popups"
            className="h-[460px] w-full bg-white"
          />
        </li>
      ))}
    </ul>
  );
}
