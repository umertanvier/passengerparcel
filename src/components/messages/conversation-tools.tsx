"use client";

import { useRef, useState } from "react";
import { useAction } from "@/lib/use-action";
import { useRouter } from "next/navigation";
import { BanIcon, FlagIcon, LoaderIcon, SendIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  blockAction,
  reportConversationAction,
  sendMessageAction,
  unblockAction,
} from "@/app/dashboard/messages/actions";
import { MESSAGE_MAX_LENGTH } from "@/lib/messaging";
import { REPORT_REASON_LABELS } from "@/lib/report-reasons";

const fieldClass =
  "w-full rounded-xl border border-input bg-white px-3.5 py-2.5 text-[15px] shadow-xs outline-none placeholder:text-muted-foreground focus-visible:border-sky focus-visible:ring-3 focus-visible:ring-sky/25";

/** Reply box. Enter adds a new line; the button sends. */
export function Composer({ conversationId }: { conversationId: string }) {
  const [body, setBody] = useState("");
  const [error, setError] = useState<string>();
  const [pending, start] = useAction(setError);
  const ref = useRef<HTMLTextAreaElement>(null);

  function send(e: React.FormEvent) {
    e.preventDefault();
    setError(undefined);
    start(async () => {
      const res = await sendMessageAction(conversationId, body);
      if (!res.ok) return setError(res.error);
      setBody("");
      // Keep the newest message and the reply box in view (not the page footer).
      requestAnimationFrame(() => {
        ref.current?.closest("form")?.scrollIntoView({ block: "end", behavior: "smooth" });
        ref.current?.focus({ preventScroll: true });
      });
    });
  }

  return (
    <form onSubmit={send} className="space-y-2 rounded-2xl border bg-white p-3 sm:p-4">
      <label htmlFor="reply" className="sr-only">
        Your reply
      </label>
      <textarea
        id="reply"
        ref={ref}
        rows={3}
        value={body}
        maxLength={MESSAGE_MAX_LENGTH}
        onChange={(e) => setBody(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && (e.ctrlKey || e.metaKey) && body.trim()) send(e);
        }}
        placeholder="Write a reply"
        className={fieldClass}
      />
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-muted-foreground">
          {body.length > MESSAGE_MAX_LENGTH - 200
            ? `${MESSAGE_MAX_LENGTH - body.length} characters left`
            : "Ctrl + Enter to send"}
        </p>
        <Button type="submit" disabled={pending || !body.trim()} className="rounded-xl">
          {pending ? (
            <LoaderIcon className="size-4 animate-spin" aria-hidden="true" />
          ) : (
            <SendIcon className="size-4" aria-hidden="true" />
          )}
          Send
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

/** Block and report, for the other person in a conversation. */
export function ConversationTools({
  conversationId,
  otherId,
  otherName,
  blockedByMe,
}: {
  conversationId: string;
  otherId: string;
  otherName: string;
  blockedByMe: boolean;
}) {
  const [panel, setPanel] = useState<"none" | "block" | "report">("none");
  const [reason, setReason] = useState("");
  const [details, setDetails] = useState("");
  const [alsoBlock, setAlsoBlock] = useState(true);
  const [error, setError] = useState<string>();
  const [done, setDone] = useState<string>();
  const [pending, start] = useAction(setError);

  function run(fn: () => Promise<{ ok: boolean; error?: string }>, message: string) {
    setError(undefined);
    start(async () => {
      const res = await fn();
      if (!res.ok) return setError(res.error);
      setPanel("none");
      setDone(message);
    });
  }

  return (
    <div className="w-full space-y-3 sm:w-auto">
      <div className="flex flex-wrap gap-2 sm:justify-end">
        {blockedByMe ? (
          <UnblockButton userId={otherId} name={otherName} />
        ) : (
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="rounded-lg"
            aria-expanded={panel === "block"}
            onClick={() => setPanel(panel === "block" ? "none" : "block")}
          >
            <BanIcon className="size-4" aria-hidden="true" /> Block
          </Button>
        )}
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="rounded-lg"
          aria-expanded={panel === "report"}
          onClick={() => setPanel(panel === "report" ? "none" : "report")}
        >
          <FlagIcon className="size-4" aria-hidden="true" /> Report
        </Button>
      </div>

      {panel === "block" && (
        <div className="space-y-3 rounded-2xl border bg-white p-4 text-sm sm:max-w-sm">
          <p>
            Block {otherName}? Neither of you will be able to send messages to the other. They
            aren’t told.
          </p>
          <div className="flex gap-2">
            <Button
              type="button"
              size="sm"
              variant="destructive"
              disabled={pending}
              onClick={() => run(() => blockAction(conversationId), `${otherName} is blocked.`)}
            >
              {pending && <LoaderIcon className="size-4 animate-spin" aria-hidden="true" />}
              Block
            </Button>
            <Button type="button" size="sm" variant="ghost" onClick={() => setPanel("none")}>
              Cancel
            </Button>
          </div>
        </div>
      )}

      {panel === "report" && (
        <form
          className="space-y-3 rounded-2xl border bg-white p-4 text-sm sm:max-w-sm"
          onSubmit={(e) => {
            e.preventDefault();
            run(
              () => reportConversationAction({ conversationId, reason, details, alsoBlock }),
              "Thanks. Our team will review this conversation.",
            );
          }}
        >
          <p>
            Our team will read this conversation to decide what to do. {otherName} isn’t told who
            reported them.
          </p>
          <label className="grid gap-1.5 font-medium text-navy">
            What’s wrong?
            <select
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              className="h-10 rounded-lg border border-input bg-white px-3"
            >
              <option value="">Choose a reason</option>
              {Object.entries(REPORT_REASON_LABELS).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </label>
          <label className="grid gap-1.5 font-medium text-navy">
            Details (optional)
            <textarea
              rows={3}
              maxLength={1000}
              value={details}
              onChange={(e) => setDetails(e.target.value)}
              className={fieldClass}
            />
          </label>
          {!blockedByMe && (
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={alsoBlock}
                onChange={(e) => setAlsoBlock(e.target.checked)}
                className="size-4 accent-navy"
              />
              Also block {otherName}
            </label>
          )}
          <div className="flex gap-2">
            <Button type="submit" size="sm" disabled={pending || !reason}>
              {pending && <LoaderIcon className="size-4 animate-spin" aria-hidden="true" />}
              Send report
            </Button>
            <Button type="button" size="sm" variant="ghost" onClick={() => setPanel("none")}>
              Cancel
            </Button>
          </div>
          <p className="text-xs text-muted-foreground">
            If someone is in danger, contact the local emergency services first.
          </p>
        </form>
      )}

      <div aria-live="polite" className="text-sm sm:text-right">
        {error && <p className="font-medium text-destructive">{error}</p>}
        {done && <p className="font-medium text-emerald-700">{done}</p>}
      </div>
    </div>
  );
}

export function UnblockButton({ userId, name }: { userId: string; name: string }) {
  const router = useRouter();
  const [error, setError] = useState<string>();
  const [pending, start] = useAction(setError);
  return (
    <>
      <Button
        type="button"
        variant="outline"
        size="sm"
        className="rounded-lg"
        disabled={pending}
        aria-label={`Unblock ${name}`}
        onClick={() => {
          setError(undefined);
          start(async () => {
            const res = await unblockAction(userId);
            if (!res.ok) return setError(res.error);
            router.refresh();
          });
        }}
      >
        {pending && <LoaderIcon className="size-4 animate-spin" aria-hidden="true" />}
        Unblock
      </Button>
      {error && (
        <span role="alert" className="text-sm font-medium text-destructive">
          {error}
        </span>
      )}
    </>
  );
}
