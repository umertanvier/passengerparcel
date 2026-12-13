import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { io } from "next/cache";
import { ArrowLeftIcon } from "lucide-react";
import { dateTime, Pill } from "@/components/admin/ui";
import { PageSkeleton } from "@/components/dashboard/page-skeleton";
import { StaffReply, TicketControls } from "@/components/support/staff-tools";
import { SupportThread } from "@/components/support/thread";
import { TicketStatus } from "@/components/support/ticket-badge";
import { getDb } from "@/db";
import { categoryLabel } from "@/lib/support";
import { requireStaff } from "@/server/admin/guard";
import { getTicketForStaff } from "@/server/support/service";

export const metadata: Metadata = { title: "Support ticket" };

type Props = PageProps<"/admin/support/[reference]">;

export default function AdminTicketPage(props: Props) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Ticket params={props.params} />
    </Suspense>
  );
}

async function Ticket({ params }: Pick<Props, "params">) {
  const { reference } = await params;
  const staff = await requireStaff(
    `/admin/support/${encodeURIComponent(reference)}`,
    "support:manage",
  );
  await io();
  const t = await getTicketForStaff(getDb(), staff, reference);
  if (!t) notFound();
  const name = t.member?.name ?? t.guestName ?? "Deleted account";
  const email = t.member?.email ?? t.guestEmail;

  return (
    <div className="space-y-8">
      <div>
        <Link
          href="/admin/support"
          className="inline-flex items-center gap-1 text-sm font-medium text-sky-ink hover:underline"
        >
          <ArrowLeftIcon className="size-4" aria-hidden="true" /> Customer Support
        </Link>
        <h1 className="mt-3 text-2xl font-bold break-words text-navy sm:text-3xl">{t.subject}</h1>
        <p className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-2 text-sm text-muted-foreground">
          <TicketStatus status={t.status} />
          <span>{t.reference}</span>
          <span>{categoryLabel(t.category)}</span>
        </p>
      </div>

      <div className="grid gap-8 xl:grid-cols-[minmax(0,1fr)_17rem]">
        <div className="min-w-0 space-y-8">
          <SupportThread
            messages={t.messages}
            viewer="staff"
            customerName={name}
            fileBase="/admin/support/files"
          />
          <StaffReply key={t.status} ticketId={t.id} status={t.status} />
        </div>

        <aside className="space-y-6 xl:order-none">
          <TicketControls
            key={`${t.status}-${t.priority}`}
            ticketId={t.id}
            status={t.status}
            priority={t.priority}
          />
          <section aria-labelledby="customer" className="space-y-2 border-t pt-5 text-sm">
            <h2 id="customer" className="font-semibold text-navy">
              Customer
            </h2>
            <p className="font-medium break-words text-navy">{name}</p>
            {email && <p className="break-words text-muted-foreground">{email}</p>}
            {t.member ? (
              <>
                <p className="flex flex-wrap gap-1.5">
                  {t.member.emailVerified ? (
                    <Pill tone="ok">Email confirmed</Pill>
                  ) : (
                    <Pill tone="warn">Email not confirmed</Pill>
                  )}
                  {t.member.banned && <Pill tone="danger">Suspended</Pill>}
                </p>
                <p className="text-muted-foreground">
                  Member since {dateTime.format(t.member.createdAt)}
                  {t.otherTickets > 0 &&
                    ` · ${t.otherTickets} other ticket${t.otherTickets === 1 ? "" : "s"}`}
                </p>
                <Link
                  href={`/admin/users/${t.member.id}`}
                  className="inline-block font-medium text-sky-ink hover:underline"
                >
                  Open account
                </Link>
              </>
            ) : t.guestEmail ? (
              <>
                <Pill tone="warn">Guest</Pill>
                <p className="text-muted-foreground">
                  Sent without signing in. We haven’t confirmed this name or email, so don’t share
                  account details or make account changes based on them alone.
                </p>
              </>
            ) : (
              <p className="text-muted-foreground">
                This person has deleted their account and can’t read new replies.
              </p>
            )}
          </section>
          <section aria-labelledby="dates" className="space-y-1 border-t pt-5 text-sm">
            <h2 id="dates" className="mb-2 font-semibold text-navy">
              Dates
            </h2>
            <p className="text-muted-foreground">Sent {dateTime.format(t.createdAt)}</p>
            <p className="text-muted-foreground">Last change {dateTime.format(t.updatedAt)}</p>
            {t.resolvedAt && (
              <p className="text-muted-foreground">Resolved {dateTime.format(t.resolvedAt)}</p>
            )}
          </section>
        </aside>
      </div>
    </div>
  );
}
