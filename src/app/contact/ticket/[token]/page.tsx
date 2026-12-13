import type { Metadata } from "next";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import { io } from "next/cache";
import { guestReplyAction } from "@/app/contact/actions";
import { PageSkeleton } from "@/components/dashboard/page-skeleton";
import { CopyLink } from "@/components/support/copy-link";
import { TicketView } from "@/components/support/ticket-view";
import { getDb } from "@/db";
import { getMyTicket } from "@/server/support/service";

// The address is the key to the request, so it's never indexed or passed on.
export const metadata: Metadata = {
  title: "Your support request",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

type Props = PageProps<"/contact/ticket/[token]">;

export default function GuestTicketPage(props: Props) {
  return (
    <div className="mx-auto w-full max-w-3xl px-4 py-10 sm:px-6 sm:py-16">
      <Suspense fallback={<PageSkeleton />}>
        <Ticket params={props.params} searchParams={props.searchParams} />
      </Suspense>
    </div>
  );
}

async function Ticket({ params, searchParams }: Props) {
  const { token } = await params;
  await io();
  const ticket = await getMyTicket(getDb(), { token });
  if (!ticket) notFound();
  return (
    <TicketView
      ticket={ticket}
      justSent={(await searchParams).sent === "1"}
      confirmation={
        <>
          <p>
            Your reference is <strong>{ticket.reference}</strong>. Our reply will appear on this
            page.
          </p>
          <p>
            <strong>Save this page’s link now.</strong> It’s the only way back to your request, and
            anyone who has it can read the conversation.
          </p>
          <CopyLink path={`/contact/ticket/${token}`} />
        </>
      }
      fileBase={`/contact/ticket/${token}/files`}
      reply={guestReplyAction.bind(null, token, ticket.id)}
    />
  );
}
