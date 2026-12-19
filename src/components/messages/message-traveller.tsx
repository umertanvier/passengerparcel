"use client";

import { useState } from "react";
import { useAction } from "@/lib/use-action";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { LoaderIcon, MessagesSquareIcon, SendIcon } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { startConversationAction } from "@/app/dashboard/messages/actions";
import { MESSAGE_MAX_LENGTH } from "@/lib/messaging";

export type MessageBoxState =
  | { kind: "signed_out"; signInHref: string }
  | { kind: "own" }
  | { kind: "sample" }
  | { kind: "blocked" }
  | { kind: "unverified_email" }
  | { kind: "existing"; conversationId: string }
  | { kind: "can_start" };

/** Website messaging on a listing page. Never reveals anyone's contact details. */
export function MessageTraveller({
  listingId,
  travellerName,
  state,
  noun = "listing",
}: {
  listingId: string;
  travellerName: string;
  state: MessageBoxState;
  /** What the page is: "listing" or "request". */
  noun?: "listing" | "request";
}) {
  const router = useRouter();
  const [body, setBody] = useState("");
  const [error, setError] = useState<string>();
  const [pending, start] = useAction(setError);

  function send(e: React.FormEvent) {
    e.preventDefault();
    setError(undefined);
    start(async () => {
      const res = await startConversationAction(listingId, body);
      if (!res.ok) return setError(res.error);
      router.push(`/dashboard/messages/${res.conversationId}`);
    });
  }

  const note = (text: React.ReactNode) => <p className="text-sm text-muted-foreground">{text}</p>;

  return (
    <div id="message" className="scroll-mt-24 space-y-3 border-t pt-4">
      <p className="flex items-center gap-2 text-sm font-semibold text-navy">
        <MessagesSquareIcon className="size-4" aria-hidden="true" /> Message {travellerName} on
        PassengerParcel
      </p>
      {state.kind === "signed_out" &&
        note(
          <>
            <Link href={state.signInHref} className="font-medium text-sky-ink hover:underline">
              Sign in
            </Link>{" "}
            to send a message. Your email and number stay private.
          </>,
        )}
      {state.kind === "own" &&
        note(
          <>
            People can message you about this {noun}. Replies go to{" "}
            <Link href="/dashboard/messages" className="font-medium text-sky-ink hover:underline">
              Messages
            </Link>
            .
          </>,
        )}
      {state.kind === "sample" && note(`This is a sample ${noun}, so there’s no one to message.`)}
      {state.kind === "blocked" && note("You can’t message this member.")}
      {state.kind === "unverified_email" &&
        note("Confirm your email address first. Check your inbox for the link we sent.")}
      {state.kind === "existing" && (
        <Link
          href={`/dashboard/messages/${state.conversationId}`}
          className={cn(buttonVariants({ variant: "outline" }), "h-11 w-full rounded-xl")}
        >
          Open your conversation
        </Link>
      )}
      {state.kind === "can_start" && (
        <form onSubmit={send} className="space-y-2">
          <label htmlFor="first-message" className="sr-only">
            Your message
          </label>
          <textarea
            id="first-message"
            rows={4}
            value={body}
            maxLength={MESSAGE_MAX_LENGTH}
            onChange={(e) => setBody(e.target.value)}
            placeholder={
              noun === "request"
                ? "Hi, I’m flying this route and could carry this. When and where could we meet?"
                : "Hi, I’d like to send a small parcel on this trip. What can you carry?"
            }
            className="w-full rounded-xl border border-input bg-white px-3.5 py-2.5 text-[15px] shadow-xs outline-none placeholder:text-muted-foreground focus-visible:border-sky focus-visible:ring-3 focus-visible:ring-sky/25"
          />
          <Button
            type="submit"
            disabled={pending || !body.trim()}
            className="h-11 w-full rounded-xl"
          >
            {pending ? (
              <LoaderIcon className="size-4 animate-spin" aria-hidden="true" />
            ) : (
              <SendIcon className="size-4" aria-hidden="true" />
            )}
            Send message
          </Button>
          {error && (
            <p role="alert" className="text-sm font-medium text-destructive">
              {error}
            </p>
          )}
          <p className="text-xs leading-5 text-muted-foreground">
            {noun === "request"
              ? "Say when you’re travelling, and ask anything you need to know about the contents."
              : "Describe what you want to send."}{" "}
            Never pay in advance, and never share one-time codes or ID documents in messages.
          </p>
        </form>
      )}
    </div>
  );
}
