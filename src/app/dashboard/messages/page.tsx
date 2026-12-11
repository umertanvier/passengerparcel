import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { io } from "next/cache";
import { MessagesSquareIcon } from "lucide-react";
import { PageSkeleton } from "@/components/dashboard/page-skeleton";
import { UnblockButton } from "@/components/messages/conversation-tools";
import { getDb } from "@/db";
import { timeAgo } from "@/lib/format";
import { cn } from "@/lib/utils";
import { requireUser } from "@/server/auth";
import { listBlocked, listConversations } from "@/server/messaging/service";

export const metadata: Metadata = { title: "Messages" };

export default function MessagesPage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Inbox />
    </Suspense>
  );
}

async function Inbox() {
  const user = await requireUser("/dashboard/messages");
  await io(); // "2 hours ago" depends on the current time
  const db = getDb();
  const [conversations, blocked] = await Promise.all([
    listConversations(db, user.id),
    listBlocked(db, user.id),
  ]);
  const now = new Date();

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-3xl font-bold text-navy">Messages</h1>
        <p className="mt-1 text-muted-foreground">
          Conversations about trips, through PassengerParcel. Nobody sees your email or number
          unless you share it.
        </p>
      </div>

      {conversations.length === 0 ? (
        <div className="flex flex-col items-center rounded-3xl border border-dashed p-12 text-center">
          <MessagesSquareIcon className="mb-3 size-8 text-muted-foreground" aria-hidden="true" />
          <p className="font-medium text-navy">No messages yet</p>
          <p className="mt-1 max-w-md text-sm text-muted-foreground">
            When you message a traveller from a listing, or someone messages you about yours, the
            conversation appears here.
          </p>
          <Link href="/explore" className="mt-4 text-sm font-medium text-sky-ink hover:underline">
            Find a trip
          </Link>
        </div>
      ) : (
        <ul className="divide-y overflow-hidden rounded-2xl border bg-white">
          {conversations.map((c) => (
            <li key={c.id}>
              <Link
                href={`/dashboard/messages/${c.id}`}
                className={cn(
                  "flex gap-3 px-4 py-4 transition-colors hover:bg-muted/60 sm:px-5",
                  c.unread && "bg-sky-mist/40",
                )}
              >
                <span
                  className={cn(
                    "mt-2 size-2 shrink-0 rounded-full",
                    c.unread ? "bg-sky" : "bg-transparent",
                  )}
                  aria-hidden="true"
                />
                <span className="min-w-0 flex-1">
                  <span className="flex flex-wrap items-baseline justify-between gap-x-3">
                    <span className={cn("text-navy", c.unread ? "font-bold" : "font-semibold")}>
                      {c.otherName}
                      {c.unread && <span className="sr-only"> (unread)</span>}
                    </span>
                    <span className="text-xs text-muted-foreground">
                      {timeAgo(c.lastMessageAt, now)}
                    </span>
                  </span>
                  <span className="block text-xs text-muted-foreground">
                    {c.role === "about_your_listing" ? "About your listing" : "Your enquiry"}:{" "}
                    {c.listingLabel}
                  </span>
                  <span className="mt-1 block truncate text-sm text-muted-foreground">
                    {c.lastFromMe && "You: "}
                    {c.preview}
                  </span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}

      {blocked.length > 0 && (
        <section aria-labelledby="blocked" className="space-y-3">
          <h2 id="blocked" className="text-lg font-semibold text-navy">
            Blocked members
          </h2>
          <p className="text-sm text-muted-foreground">
            You and these members can’t message each other.
          </p>
          <ul className="divide-y rounded-2xl border bg-white">
            {blocked.map((b) => (
              <li key={b.id} className="flex items-center justify-between gap-3 px-4 py-3">
                <span className="font-medium text-navy">{b.name}</span>
                <UnblockButton userId={b.id} name={b.name} />
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
