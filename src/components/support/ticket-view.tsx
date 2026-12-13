import type { ReactNode } from "react";
import { CheckCircle2Icon } from "lucide-react";
import { ReplyForm } from "@/components/support/reply-form";
import { SupportThread } from "@/components/support/thread";
import { TicketStatus } from "@/components/support/ticket-badge";
import { categoryLabel, CUSTOMER_STATUS_HINT } from "@/lib/support";
import type { getMyTicket, SupportResult } from "@/server/support/service";

type Ticket = NonNullable<Awaited<ReturnType<typeof getMyTicket>>>;

const day = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "long",
  year: "numeric",
  timeZone: "UTC",
});

/** A customer's own ticket: what it's about, where it stands, and the conversation. */
export function TicketView({
  ticket: t,
  justSent,
  confirmation,
  fileBase,
  reply,
}: {
  ticket: Ticket;
  justSent: boolean;
  /** Shown once, right after sending. */
  confirmation: ReactNode;
  fileBase: string;
  reply: (fd: FormData) => Promise<SupportResult>;
}) {
  return (
    <div className="space-y-8">
      {justSent && (
        <div
          role="status"
          className="flex gap-4 rounded-3xl border border-emerald-300 bg-emerald-50 p-5 text-emerald-950 sm:p-6"
        >
          <CheckCircle2Icon
            aria-hidden="true"
            className="mt-0.5 size-6 shrink-0 text-emerald-700"
          />
          <div className="min-w-0 space-y-2 leading-7">
            <p className="font-heading text-lg font-bold">We’ve got your request</p>
            {confirmation}
          </div>
        </div>
      )}
      <header>
        <p className="text-sm font-semibold tracking-wide text-sky-ink">{t.reference}</p>
        <h1 className="mt-1 text-2xl font-bold text-balance break-words text-navy sm:text-4xl">
          {t.subject}
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">
          {categoryLabel(t.category)} · Sent {day.format(t.createdAt)}
        </p>
        <div className="mt-5 flex flex-col gap-2 border-y border-navy/12 py-4 sm:flex-row sm:items-center sm:gap-4">
          <span>
            <span className="sr-only">Status: </span>
            <TicketStatus status={t.status} />
          </span>
          <p className="text-sm text-navy/80">{CUSTOMER_STATUS_HINT[t.status]}</p>
        </div>
      </header>
      <SupportThread messages={t.messages} viewer="customer" fileBase={fileBase} />
      <ReplyForm action={reply} resolved={t.status === "resolved"} />
      <p className="text-sm leading-6 text-muted-foreground">
        We’ll never ask for your password, one-time codes or full card details. Please don’t send
        them here.
      </p>
    </div>
  );
}
