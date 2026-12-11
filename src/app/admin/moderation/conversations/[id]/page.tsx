import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { io } from "next/cache";
import { ArrowLeftIcon, EyeIcon } from "lucide-react";
import { PageSkeleton } from "@/components/dashboard/page-skeleton";
import { ActionForm } from "@/components/admin/action-form";
import { PageHeader, Pill, dateTime } from "@/components/admin/ui";
import { getDb } from "@/db";
import { cn } from "@/lib/utils";
import { requireStaff } from "@/server/admin/guard";
import { getConversationForStaff } from "@/server/messaging/service";
import { REPORT_REASONS } from "@/server/moderation/service";
import { setMessageHiddenAction } from "../../../actions";

export const metadata: Metadata = { title: "Reported conversation" };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default function ReportedConversationPage(
  props: PageProps<"/admin/moderation/conversations/[id]">,
) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <ReportedConversation params={props.params} />
    </Suspense>
  );
}

async function ReportedConversation({
  params,
}: Pick<PageProps<"/admin/moderation/conversations/[id]">, "params">) {
  const { id } = await params;
  const staff = await requireStaff(
    `/admin/moderation/conversations/${encodeURIComponent(id)}`,
    "report:review",
  );
  if (!UUID.test(id)) notFound();
  await io(); // each view is written to the audit log
  const c = await getConversationForStaff(getDb(), staff, id);
  if (!c) notFound();

  return (
    <div className="space-y-8">
      <div>
        <Link
          href="/admin/moderation#reports"
          className="inline-flex items-center gap-1 text-sm font-medium text-sky-ink hover:underline"
        >
          <ArrowLeftIcon className="size-4" aria-hidden="true" /> Review & reports
        </Link>
        <PageHeader
          title="Reported conversation"
          description={`Between ${c.enquirerName ?? "a deleted account"} (enquirer) and ${c.publisherName ?? "a deleted account"} (traveller), about ${c.listingLabel}.`}
        />
      </div>

      <p className="flex items-start gap-2 rounded-2xl border bg-muted/50 p-4 text-sm text-muted-foreground">
        <EyeIcon className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
        Private messages. Only conversations someone has reported can be opened here, and your view
        has been recorded in the audit log. Handle the report from Review & reports.
      </p>

      <section aria-labelledby="reports-h" className="space-y-3">
        <h2 id="reports-h" className="text-lg font-semibold text-navy">
          Reports ({c.reports.length})
        </h2>
        <ul className="space-y-2">
          {c.reports.map((r) => (
            <li key={r.id} className="rounded-xl border bg-white p-3 text-sm">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-medium text-navy">{REPORT_REASONS[r.reason]}</span>
                <Pill tone={r.status === "open" ? "warn" : "muted"}>{r.status}</Pill>
                <span className="text-muted-foreground">
                  {dateTime.format(r.createdAt)} · by{" "}
                  {r.reporterId === c.enquirerId
                    ? "the enquirer"
                    : r.reporterId === c.publisherId
                      ? "the traveller"
                      : "a deleted account"}
                </span>
              </div>
              {r.details && <p className="mt-1 whitespace-pre-line text-navy">{r.details}</p>}
            </li>
          ))}
        </ul>
        <div className="flex flex-wrap gap-2 text-sm">
          {c.enquirerId && (
            <Link
              href={`/admin/users/${c.enquirerId}`}
              className="rounded-lg border px-2.5 py-1 hover:bg-muted"
            >
              Open enquirer
            </Link>
          )}
          {c.publisherId && (
            <Link
              href={`/admin/users/${c.publisherId}`}
              className="rounded-lg border px-2.5 py-1 hover:bg-muted"
            >
              Open traveller
            </Link>
          )}
          {c.listingSlug && (
            <Link
              href={`/admin/listings?q=${encodeURIComponent(c.listingSlug)}`}
              className="rounded-lg border px-2.5 py-1 hover:bg-muted"
            >
              Open listing
            </Link>
          )}
        </div>
      </section>

      <section aria-labelledby="messages-h" className="space-y-3">
        <h2 id="messages-h" className="text-lg font-semibold text-navy">
          Messages ({c.messages.length})
        </h2>
        <ol className="space-y-3">
          {c.messages.map((m) => (
            <li
              key={m.id}
              className={cn(
                "space-y-2 rounded-2xl border p-4",
                m.hiddenAt ? "border-dashed bg-muted/40" : "bg-white",
              )}
            >
              <div className="flex flex-wrap items-center gap-2 text-sm">
                <span className="font-semibold text-navy">{m.sender}</span>
                <span className="text-muted-foreground">{dateTime.format(m.createdAt)}</span>
                {m.hiddenAt && <Pill tone="muted">Hidden from members</Pill>}
              </div>
              <p className="text-[15px] leading-6 break-words whitespace-pre-wrap text-navy">
                {m.body}
              </p>
              <ActionForm
                label={m.hiddenAt ? "Show again" : "Hide message"}
                variant="ghost"
                reasonLabel={m.hiddenAt ? "Why it can be shown" : "Why it’s hidden"}
                reasonPlaceholder={
                  m.hiddenAt ? "e.g. Reviewed, not a scam" : "e.g. Asked for payment up front"
                }
                description={
                  m.hiddenAt
                    ? undefined
                    : "Both members will see “This message was removed by PassengerParcel”. The text is kept here."
                }
                action={setMessageHiddenAction.bind(null, m.id, !m.hiddenAt)}
              />
            </li>
          ))}
        </ol>
      </section>
    </div>
  );
}
