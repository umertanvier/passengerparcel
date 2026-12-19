import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { io } from "next/cache";
import { PageSkeleton } from "@/components/dashboard/page-skeleton";
import { ActionForm } from "@/components/admin/action-form";
import {
  Empty,
  ListingStatusBadge,
  PageHeader,
  Pill,
  Section,
  dateOnly,
  dateTime,
} from "@/components/admin/ui";
import { getDb } from "@/db";
import { formatMoney } from "@/lib/listing-rules";
import { describeFlag } from "@/lib/risk-rules";
import { requireStaff } from "@/server/admin/guard";
import { listModerationQueue, listReports, REPORT_REASONS } from "@/server/moderation/service";
import {
  approveListingAction,
  listingAction,
  rejectListingAction,
  resolveReportAction,
} from "../actions";

export const metadata: Metadata = { title: "Review & reports" };

export default function ModerationPage(props: PageProps<"/admin/moderation">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Moderation searchParams={props.searchParams} />
    </Suspense>
  );
}

const DAY = 86_400_000;

async function Moderation({
  searchParams,
}: {
  searchParams: PageProps<"/admin/moderation">["searchParams"];
}) {
  await requireStaff("/admin/moderation", "listing:moderate");
  const showHandled = (await searchParams).reports === "handled";
  await io();
  const now = new Date();
  const db = getDb();
  const [queue, openReports, handled] = await Promise.all([
    listModerationQueue(db),
    listReports(db, { status: "open" }),
    showHandled
      ? listReports(db, { limit: 100 }).then((r) => r.filter((x) => x.status !== "open"))
      : Promise.resolve([]),
  ]);

  return (
    <div className="space-y-12">
      <PageHeader
        title="Review & reports"
        description="Listings held by a risk rule, by several reports or by staff wait here until someone approves or rejects them. Every decision is logged."
      />

      <Section
        title={`Waiting for review (${queue.length})`}
        description="Rejecting a listing that has never been live refunds its fee in full and emails the publisher."
      >
        {queue.length === 0 ? (
          <Empty>Nothing waiting for review.</Empty>
        ) : (
          <ul className="space-y-4">
            {queue.map((l) => {
              const ageDays = Math.floor((now.getTime() - l.publisherSince.getTime()) / DAY);
              const firstReview = !l.publishedAt;
              return (
                <li key={l.id} className="space-y-4 rounded-2xl border bg-white p-5">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <p className="text-lg font-semibold text-navy">
                        {l.origin} → {l.destination}
                      </p>
                      <p className="text-sm text-muted-foreground">
                        {l.kind === "request" ? (
                          <>
                            Parcel request: {l.itemName} · {l.originCountry} →{" "}
                            {l.destinationCountry} · needed by{" "}
                            {dateOnly.format(new Date(l.departureDate))} · about {l.capacityKg} kg
                            {l.budgetMinor !== null
                              ? ` · budget ${formatMoney(l.budgetMinor, l.currencyCode, l.minorUnits)}`
                              : ""}
                          </>
                        ) : (
                          <>
                            {l.originCountry} → {l.destinationCountry} · departs{" "}
                            {dateOnly.format(new Date(l.departureDate))} · {l.capacityKg} kg ·{" "}
                            {formatMoney(l.pricePerKgMinor ?? 0, l.currencyCode, l.minorUnits)} per
                            kg
                            {l.airlineName ? ` · ${l.airlineName}` : ""}
                          </>
                        )}
                      </p>
                    </div>
                    <Pill tone={firstReview ? "info" : "warn"}>
                      {firstReview
                        ? l.kind === "request"
                          ? "First review (free request)"
                          : "First review (paid)"
                        : "Was live, now held"}
                    </Pill>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    {l.riskFlags.map((f) => (
                      <Pill key={f} tone="warn">
                        {f.startsWith("reports:")
                          ? `${f.split(":")[1]} reports`
                          : f === "staff_hold"
                            ? "Held by staff"
                            : describeFlag(f)}
                      </Pill>
                    ))}
                    {l.openReports > 0 && (
                      <Pill tone="danger">
                        {l.openReports} open report{l.openReports === 1 ? "" : "s"}
                      </Pill>
                    )}
                  </div>

                  {(l.description || l.routeNotes) && (
                    <div className="space-y-2 rounded-xl bg-muted/40 p-3 text-sm whitespace-pre-line text-navy">
                      {l.description && <p>{l.description}</p>}
                      {l.routeNotes && (
                        <p className="text-muted-foreground">Route notes: {l.routeNotes}</p>
                      )}
                    </div>
                  )}

                  <p className="text-sm text-muted-foreground">
                    Posted by{" "}
                    <Link
                      href={`/admin/users/${l.publisherId}`}
                      className="font-medium text-navy underline-offset-2 hover:underline"
                    >
                      {l.publisherName}
                    </Link>{" "}
                    ({l.publisherEmail}) · account{" "}
                    {ageDays === 0
                      ? "created today"
                      : `${ageDays} day${ageDays === 1 ? "" : "s"} old`}
                    {l.expiresAt <= now && " · departure date has passed"}
                  </p>

                  <div className="flex flex-wrap items-start gap-2">
                    <ActionForm
                      label="Approve"
                      variant="default"
                      reason="optional"
                      reasonLabel="Note (kept in the audit log)"
                      description="It goes live now. The publisher is emailed and matching alerts are sent."
                      action={approveListingAction.bind(null, l.id)}
                    />
                    <ActionForm
                      label={firstReview ? "Reject and refund" : "Remove"}
                      variant="destructive"
                      reasonLabel="Reason (sent to the publisher and kept in the audit log)"
                      reasonPlaceholder="e.g. Carrying cash for others isn’t allowed."
                      description={
                        firstReview
                          ? "The listing is removed and the listing fee refunded in full."
                          : "The listing is removed. It was live before, so the fee isn’t refunded."
                      }
                      action={
                        firstReview
                          ? rejectListingAction.bind(null, l.id)
                          : listingAction.bind(null, l.id, "remove")
                      }
                    />
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </Section>

      <div id="reports" className="scroll-mt-24">
        <Section
          title={`Open reports (${openReports.length})`}
          description={
            <>
              Oldest first. Three reports from different visitors hold a live listing for review
              automatically.{" "}
              <Link
                href={
                  showHandled
                    ? "/admin/moderation#reports"
                    : "/admin/moderation?reports=handled#reports"
                }
                className="text-navy underline underline-offset-2"
              >
                {showHandled ? "Hide handled reports" : "Show handled reports"}
              </Link>
            </>
          }
        >
          {openReports.length === 0 ? (
            <Empty>No open reports.</Empty>
          ) : (
            <ReportList reports={openReports} />
          )}
        </Section>
      </div>

      {showHandled && (
        <Section title="Recently handled reports">
          {handled.length === 0 ? (
            <Empty>No handled reports yet.</Empty>
          ) : (
            <ReportList reports={handled} />
          )}
        </Section>
      )}
    </div>
  );
}

type ReportRow = Awaited<ReturnType<typeof listReports>>[number];

function ReportList({ reports }: { reports: ReportRow[] }) {
  return (
    <ul className="space-y-3">
      {reports.map((r) => (
        <li key={r.id} className="space-y-3 rounded-2xl border bg-white p-4">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <p className="font-medium text-navy">{REPORT_REASONS[r.reason]}</p>
              <p className="text-sm text-muted-foreground">
                {r.targetType === "user" ? "About the person: " : ""}
                {r.targetLabel}
              </p>
            </div>
            <div className="flex items-center gap-2">
              {/* A conversation report is about a person; the listing may be the reporter's own. */}
              {r.listingStatus && !r.conversationId && (
                <ListingStatusBadge status={r.listingStatus} />
              )}
              {r.conversationId && <Pill tone="info">Messages</Pill>}
              {r.status !== "open" && (
                <Pill tone={r.status === "actioned" ? "ok" : "muted"}>
                  {r.status === "actioned" ? "Actioned" : "Dismissed"}
                </Pill>
              )}
            </div>
          </div>
          {r.details && (
            <p className="rounded-xl bg-muted/40 p-3 text-sm whitespace-pre-line text-navy">
              {r.details}
            </p>
          )}
          <p className="text-xs text-muted-foreground">
            {dateTime.format(r.createdAt)} · from{" "}
            {r.reporterName ?? (r.reporterEmail ? r.reporterEmail : "a signed-out visitor")}
            {r.reporterName && r.reporterEmail ? ` (${r.reporterEmail})` : ""}
          </p>
          {r.status !== "open" ? (
            r.resolutionNote && (
              <p className="text-sm text-muted-foreground">Outcome: {r.resolutionNote}</p>
            )
          ) : (
            <div className="flex flex-wrap items-start gap-2">
              {r.listingSlug && (
                <Link
                  href={`/admin/listings?q=${encodeURIComponent(r.listingSlug)}`}
                  className="inline-flex h-7 items-center rounded-lg border px-2.5 text-sm hover:bg-muted"
                >
                  Open listing
                </Link>
              )}
              {r.conversationId && (
                <Link
                  href={`/admin/moderation/conversations/${r.conversationId}`}
                  className="inline-flex h-7 items-center rounded-lg border border-sky/50 bg-sky-mist/40 px-2.5 text-sm font-medium hover:bg-sky-mist"
                >
                  Read conversation
                </Link>
              )}
              {r.targetUserId && (
                <Link
                  href={`/admin/users/${r.targetUserId}`}
                  className="inline-flex h-7 items-center rounded-lg border px-2.5 text-sm hover:bg-muted"
                >
                  Open user
                </Link>
              )}
              {r.listingId && r.listingStatus === "published" && !r.conversationId && (
                <ActionForm
                  label="Hold listing"
                  reasonPlaceholder="e.g. Checking a scam report"
                  description="Hides the listing until someone approves it in the review queue."
                  action={listingAction.bind(null, r.listingId, "hold")}
                />
              )}
              <ActionForm
                label="Mark actioned"
                reasonLabel="What was done (kept in the audit log)"
                action={resolveReportAction.bind(null, r.id, "actioned")}
              />
              <ActionForm
                label="Dismiss"
                variant="ghost"
                reasonLabel="Why no action is needed"
                action={resolveReportAction.bind(null, r.id, "dismissed")}
              />
            </div>
          )}
        </li>
      ))}
    </ul>
  );
}
