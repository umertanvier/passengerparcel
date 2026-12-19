import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { io } from "next/cache";
import { ArrowLeftIcon, ShieldAlertIcon } from "lucide-react";
import { PageSkeleton } from "@/components/dashboard/page-skeleton";
import { ConversationTools, Composer } from "@/components/messages/conversation-tools";
import { getDb } from "@/db";
import { cn } from "@/lib/utils";
import { requireUser } from "@/server/auth";
import { getConversation } from "@/server/messaging/service";

export const metadata: Metadata = { title: "Conversation" };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const timeFmt = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "UTC",
});

export default function ConversationPage(props: PageProps<"/dashboard/messages/[id]">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Conversation params={props.params} />
    </Suspense>
  );
}

async function Conversation({ params }: Pick<PageProps<"/dashboard/messages/[id]">, "params">) {
  const { id } = await params;
  const user = await requireUser(`/dashboard/messages/${encodeURIComponent(id)}`);
  if (!UUID.test(id)) notFound();
  await io(); // marks the conversation as read now
  const c = await getConversation(getDb(), user.id, id);
  if (!c) notFound();

  return (
    <div className="space-y-6">
      <div>
        <Link
          href="/dashboard/messages"
          className="inline-flex items-center gap-1 text-sm font-medium text-sky-ink hover:underline"
        >
          <ArrowLeftIcon className="size-4" aria-hidden="true" /> Messages
        </Link>
        <div className="mt-2 flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold text-navy sm:text-3xl">{c.otherName}</h1>
            <p className="mt-1 text-sm text-muted-foreground">
              {c.side === "publisher"
                ? c.listing?.isRequest
                  ? "About your parcel request"
                  : "About your listing"
                : "Your enquiry"}
              :{" "}
              {c.listing?.live ? (
                <Link href={c.listing.path} className="text-sky-ink hover:underline">
                  {c.listingLabel}
                </Link>
              ) : (
                <>{c.listingLabel} (no longer live)</>
              )}
            </p>
          </div>
          {c.otherId && (
            <ConversationTools
              conversationId={c.id}
              otherId={c.otherId}
              otherName={c.otherName}
              blockedByMe={c.blockedByMe}
            />
          )}
        </div>
      </div>

      <p className="flex items-start gap-2 rounded-2xl border border-amber-300 bg-amber-50 p-4 text-sm leading-6 text-amber-950">
        <ShieldAlertIcon className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
        <span>
          Agree everything before you travel and inspect every item yourself. Never pay in advance
          to someone you can’t verify, and never share one-time codes, passwords or ID documents.
          PassengerParcel staff will never message you here.
        </span>
      </p>

      <ol className="space-y-3" aria-label="Messages">
        {c.messages.map((m) => (
          <li key={m.id} className={cn("flex", m.mine ? "justify-end" : "justify-start")}>
            <div
              className={cn(
                "max-w-[85%] rounded-2xl px-4 py-2.5 sm:max-w-[75%]",
                m.mine ? "bg-navy text-white" : "border bg-white text-navy",
              )}
            >
              <p className="sr-only">{m.mine ? "You" : c.otherName}:</p>
              {m.body === null ? (
                <p className="text-sm italic opacity-80">
                  This message was removed by PassengerParcel.
                </p>
              ) : (
                <p className="text-[15px] leading-6 break-words whitespace-pre-wrap">{m.body}</p>
              )}
              <p
                className={cn(
                  "mt-1 text-right text-[11px]",
                  m.mine ? "text-white/70" : "text-muted-foreground",
                )}
              >
                {timeFmt.format(m.createdAt)} UTC
              </p>
            </div>
          </li>
        ))}
      </ol>

      {c.cannotReply ? (
        <p className="rounded-2xl border bg-muted p-4 text-sm text-muted-foreground">
          {c.cannotReply}
        </p>
      ) : (
        <Composer conversationId={c.id} />
      )}
    </div>
  );
}
