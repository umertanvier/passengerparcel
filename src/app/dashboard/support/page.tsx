import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { io } from "next/cache";
import { LifeBuoyIcon, PlusIcon } from "lucide-react";
import { PageSkeleton } from "@/components/dashboard/page-skeleton";
import { TicketStatus } from "@/components/support/ticket-badge";
import { buttonVariants } from "@/components/ui/button";
import { getDb } from "@/db";
import { timeAgo } from "@/lib/format";
import { categoryLabel } from "@/lib/support";
import { cn } from "@/lib/utils";
import { requireUser } from "@/server/auth";
import { listMyTickets } from "@/server/support/service";

export const metadata: Metadata = { title: "Support requests" };

export default function SupportPage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Tickets />
    </Suspense>
  );
}

async function Tickets() {
  const user = await requireUser("/dashboard/support");
  await io(); // "2 hours ago" depends on the current time
  const tickets = await listMyTickets(getDb(), user.id);
  const now = new Date();

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold text-navy">Support requests</h1>
          <p className="mt-1 text-muted-foreground">
            Everything you’ve asked us, and our replies, in one place.
          </p>
        </div>
        <Link
          href="/contact"
          className={cn(buttonVariants({ size: "lg" }), "h-11 rounded-xl px-4")}
        >
          <PlusIcon aria-hidden="true" /> New request
        </Link>
      </div>

      {tickets.length === 0 ? (
        <div className="flex flex-col items-center rounded-3xl border border-dashed p-12 text-center">
          <LifeBuoyIcon className="mb-3 size-8 text-muted-foreground" aria-hidden="true" />
          <p className="font-medium text-navy">No support requests yet</p>
          <p className="mt-1 max-w-md text-sm text-muted-foreground">
            If you have a question, a problem or a complaint, send it to us and follow the
            conversation here.
          </p>
        </div>
      ) : (
        <ul className="divide-y overflow-hidden rounded-2xl border bg-white">
          {tickets.map((t) => (
            <li key={t.reference}>
              <Link
                href={`/dashboard/support/${t.reference}`}
                className={cn(
                  "flex flex-col gap-2 px-4 py-4 transition-colors hover:bg-muted/60 sm:flex-row sm:items-center sm:gap-5 sm:px-5",
                  t.unread && "bg-sky-mist/60",
                )}
              >
                <span className="min-w-0 flex-1">
                  <span
                    className={cn(
                      "block truncate text-navy",
                      t.unread ? "font-bold" : "font-semibold",
                    )}
                  >
                    {t.subject}
                  </span>
                  <span className="block text-sm text-muted-foreground">
                    {t.reference} · {categoryLabel(t.category)} ·{" "}
                    {t.lastMessageBy === "staff" ? "we replied" : "you wrote"}{" "}
                    {timeAgo(t.lastMessageAt, now)}
                  </span>
                </span>
                <span className="flex items-center gap-2">
                  {t.unread && (
                    <span className="rounded-full bg-navy px-2.5 py-1 text-xs font-semibold text-white">
                      New reply
                    </span>
                  )}
                  <TicketStatus status={t.status} />
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
