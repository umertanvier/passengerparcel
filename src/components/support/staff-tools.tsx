"use client";

import { useState } from "react";
import { LoaderIcon } from "lucide-react";
import {
  staffNoteAction,
  staffReplyAction,
  ticketPriorityAction,
  ticketStatusAction,
} from "@/app/admin/support/actions";
import { fieldClass } from "@/components/admin/action-form";
import { showToast } from "@/components/admin/toaster";
import { Button } from "@/components/ui/button";
import {
  PRIORITY_LABELS,
  STATUS_LABELS,
  SUPPORT_LIMITS,
  SUPPORT_PRIORITIES,
  SUPPORT_STATUSES,
  type SupportPriority,
  type SupportStatus,
} from "@/lib/support";
import { useAction } from "@/lib/use-action";
import { cn } from "@/lib/utils";
import type { SupportResult } from "@/server/support/service";

/** One box for both: a reply the customer sees, or a note only staff see. */
export function StaffReply({ ticketId, status }: { ticketId: string; status: SupportStatus }) {
  const [mode, setMode] = useState<"reply" | "note">("reply");
  const [body, setBody] = useState("");
  const [next, setNext] = useState<SupportStatus>(
    status === "resolved" ? "resolved" : "awaiting_customer",
  );
  const [error, setError] = useState<string>();
  const [pending, start] = useAction(setError);
  const note = mode === "note";

  function send(e: React.FormEvent) {
    e.preventDefault();
    setError(undefined);
    start(async () => {
      const res = note
        ? await staffNoteAction(ticketId, body)
        : await staffReplyAction(ticketId, body, next);
      if (!res.ok) return setError(res.error);
      setBody("");
      showToast(note ? "Note saved. Only staff can see it." : "Reply sent.");
    });
  }

  return (
    <form
      onSubmit={send}
      className={cn(
        "space-y-3 rounded-2xl border p-4 sm:p-5",
        note ? "border-dashed border-amber-400 bg-amber-50" : "bg-white",
      )}
    >
      <div role="group" aria-label="What to write" className="flex gap-1">
        {(["reply", "note"] as const).map((m) => (
          <button
            key={m}
            type="button"
            aria-pressed={mode === m}
            onClick={() => setMode(m)}
            className={cn(
              "min-h-10 rounded-lg px-3 text-sm font-semibold transition-colors",
              mode === m ? "bg-navy text-white" : "text-navy hover:bg-navy/8",
            )}
          >
            {m === "reply" ? "Reply to customer" : "Internal note"}
          </button>
        ))}
      </div>
      <textarea
        aria-label={note ? "Internal note" : "Reply to customer"}
        rows={5}
        value={body}
        maxLength={SUPPORT_LIMITS.messageMax}
        onChange={(e) => setBody(e.target.value)}
        className={cn(fieldClass, "text-[15px] leading-6")}
      />
      <div className="flex flex-wrap items-end justify-between gap-3">
        {note ? (
          <p className="text-sm text-amber-900">
            Only staff can see this. The status won’t change.
          </p>
        ) : (
          <label className="space-y-1 text-xs font-medium text-navy">
            After sending, set the status to
            <select
              value={next}
              onChange={(e) => setNext(e.target.value as SupportStatus)}
              className={cn(fieldClass, "font-normal")}
            >
              {SUPPORT_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {STATUS_LABELS[s]}
                </option>
              ))}
            </select>
          </label>
        )}
        <Button type="submit" size="lg" disabled={pending || !body.trim()} className="h-10 px-4">
          {pending && <LoaderIcon className="animate-spin" aria-hidden="true" />}
          {note ? "Save note" : "Send reply"}
        </Button>
      </div>
      {error && (
        <p role="alert" className="text-sm font-medium text-destructive">
          {error}
        </p>
      )}
    </form>
  );
}

/** Status and priority without writing a message, plus one-click resolve and reopen. */
export function TicketControls({
  ticketId,
  status,
  priority,
}: {
  ticketId: string;
  status: SupportStatus;
  priority: SupportPriority;
}) {
  const [error, setError] = useState<string>();
  const [pending, start] = useAction(setError);

  function run(work: () => Promise<SupportResult>, message: string) {
    setError(undefined);
    start(async () => {
      const res = await work();
      if (!res.ok) return setError(res.error);
      showToast(message);
    });
  }

  return (
    <section aria-label="Ticket controls" className="space-y-4">
      <Button
        type="button"
        size="lg"
        variant={status === "resolved" ? "outline" : "default"}
        disabled={pending}
        className="h-11 w-full"
        onClick={() =>
          status === "resolved"
            ? run(() => ticketStatusAction(ticketId, "open"), "Ticket reopened.")
            : run(() => ticketStatusAction(ticketId, "resolved"), "Ticket resolved.")
        }
      >
        {status === "resolved" ? "Reopen ticket" : "Mark as resolved"}
      </Button>
      <label className="block space-y-1 text-xs font-medium text-navy">
        Status
        <select
          defaultValue={status}
          disabled={pending}
          onChange={(e) =>
            run(() => ticketStatusAction(ticketId, e.target.value), "Status updated.")
          }
          className={cn(fieldClass, "font-normal")}
        >
          {SUPPORT_STATUSES.map((s) => (
            <option key={s} value={s}>
              {STATUS_LABELS[s]}
            </option>
          ))}
        </select>
      </label>
      <label className="block space-y-1 text-xs font-medium text-navy">
        Priority (not shown to the customer)
        <select
          defaultValue={priority}
          disabled={pending}
          onChange={(e) =>
            run(() => ticketPriorityAction(ticketId, e.target.value), "Priority updated.")
          }
          className={cn(fieldClass, "font-normal")}
        >
          {SUPPORT_PRIORITIES.map((p) => (
            <option key={p} value={p}>
              {PRIORITY_LABELS[p]}
            </option>
          ))}
        </select>
      </label>
      {error && (
        <p role="alert" className="text-sm font-medium text-destructive">
          {error}
        </p>
      )}
    </section>
  );
}
