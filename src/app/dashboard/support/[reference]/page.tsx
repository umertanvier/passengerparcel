import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { io } from "next/cache";
import { ArrowLeftIcon } from "lucide-react";
import { PageSkeleton } from "@/components/dashboard/page-skeleton";
import { TicketView } from "@/components/support/ticket-view";
import { getDb } from "@/db";
import { requireUser } from "@/server/auth";
import { getMyTicket } from "@/server/support/service";
import { memberReplyAction } from "../actions";

export const metadata: Metadata = { title: "Support request" };

type Props = PageProps<"/dashboard/support/[reference]">;

export default function SupportTicketPage(props: Props) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Ticket params={props.params} searchParams={props.searchParams} />
    </Suspense>
  );
}

async function Ticket({ params, searchParams }: Props) {
  const { reference } = await params;
  const user = await requireUser(`/dashboard/support/${encodeURIComponent(reference)}`);
  await io(); // marks the reply as read now
  const ticket = await getMyTicket(getDb(), { userId: user.id, reference });
  if (!ticket) notFound();

  return (
    <div className="max-w-3xl space-y-6">
      <Link
        href="/dashboard/support"
        className="inline-flex items-center gap-1 text-sm font-medium text-sky-ink hover:underline"
      >
        <ArrowLeftIcon className="size-4" aria-hidden="true" /> Support requests
      </Link>
      <TicketView
        ticket={ticket}
        justSent={(await searchParams).sent === "1"}
        confirmation={
          <p>
            Your reference is <strong>{ticket.reference}</strong>. Our reply will appear on this
            page, and you’ll always find it under Support in your dashboard.
          </p>
        }
        fileBase="/dashboard/support/files"
        reply={memberReplyAction.bind(null, ticket.id)}
      />
    </div>
  );
}
