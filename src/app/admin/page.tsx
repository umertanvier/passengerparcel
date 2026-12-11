import type { Metadata } from "next";
import { Suspense } from "react";
import { io } from "next/cache";
import { redirect } from "next/navigation";
import { PageSkeleton } from "@/components/dashboard/page-skeleton";
import { BarList, PageHeader, Section, StatCard, TimeBars, dateOnly } from "@/components/admin/ui";
import { getDb } from "@/db";
import { STATUS_LABELS, type ListingStatus } from "@/lib/listing-rules";
import { getAdminOverview } from "@/server/admin/analytics";
import { requireStaff } from "@/server/admin/guard";
import { hasPermission } from "@/server/auth/permissions";
import { getHelpAttention } from "@/server/help/service";

// The layout's "%s · Admin" template doesn't apply to a page in the same folder.
export const metadata: Metadata = { title: { absolute: "Overview · Admin" } };

export default function AdminOverviewPage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Overview />
    </Suspense>
  );
}

const STATUS_ORDER: ListingStatus[] = [
  "published",
  "pending_moderation",
  "pending_payment",
  "draft",
  "payment_failed",
  "paused",
  "expired",
  "removed_by_publisher",
  "removed_by_admin",
];

async function Overview() {
  const staff = await requireStaff("/admin");
  // Content reviewers only work on Travel Help.
  if (!hasPermission(staff.role, "listing:moderate")) redirect("/admin/help");
  await io();
  const now = new Date();
  const canEditHelp = hasPermission(staff.role, "help:edit");
  const [o, help] = await Promise.all([
    getAdminOverview(getDb(), now),
    canEditHelp ? getHelpAttention(getDb(), now) : null,
  ]);
  const isAdmin = staff.role === "admin";

  return (
    <div className="space-y-10">
      <PageHeader
        title="Overview"
        description="Live numbers from the database. Sample listings are never counted."
      />

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <StatCard
          label="Waiting for review"
          value={o.reviewQueue}
          href="/admin/moderation"
          hint={o.reviewQueue ? "Review now" : "Nothing waiting"}
        />
        <StatCard label="Open reports" value={o.openReports} href="/admin/moderation#reports" />
        <StatCard
          label="Live listings"
          value={o.activeListings}
          href="/admin/listings?status=published"
        />
        <StatCard
          label="Registered users"
          value={o.users}
          hint={`${o.newUsers30} new in 30 days · ${o.suspendedUsers} suspended`}
          href="/admin/users"
        />
      </div>

      {help && (help.toReview > 0 || help.openFeedback > 0) && (
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          <StatCard
            label="Travel Help to review"
            value={help.toReview}
            href="/admin/help"
            hint="Drafts and entries not checked in 6 months"
          />
          <StatCard
            label="Outdated-info reports"
            value={help.openFeedback}
            href="/admin/help#feedback"
          />
        </div>
      )}

      <Section title="Listings by status" description="All non-sample listings ever created.">
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
          {STATUS_ORDER.map((s) => (
            <StatCard
              key={s}
              label={STATUS_LABELS[s]}
              value={o.statusCounts[s] ?? 0}
              href={`/admin/listings?status=${s}`}
            />
          ))}
        </div>
      </Section>

      <div className="grid gap-10 lg:grid-cols-2">
        <Section title="Listings created per week" description="Last 12 weeks, including drafts.">
          <TimeBars
            label="Listings created per week"
            points={o.createdByWeek.map((w) => ({
              key: w.week,
              label: dateOnly.format(new Date(w.week)),
              value: w.n,
            }))}
          />
        </Section>
        <Section title="Live listings by origin country">
          {o.activeByCountry.length ? (
            <BarList
              valueLabel="Live listings"
              rows={o.activeByCountry.map((c) => ({ label: c.name, value: c.n }))}
            />
          ) : (
            <p className="text-sm text-muted-foreground">No live listings yet.</p>
          )}
        </Section>
      </div>

      {isAdmin && (
        <Section
          title="Revenue"
          description="Listing fees received, per currency (no conversion). Refunds are shown on the Revenue page."
        >
          {o.revenue.length ? (
            <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
              {o.revenue.map((r) => (
                <StatCard
                  key={r.total.currencyCode}
                  label={`Listing fees · ${r.total.currencyCode}`}
                  value={r.total.formatted}
                  hint={`${r.total.count} paid · last 30 days ${r.last30.formatted}`}
                  href="/admin/revenue"
                />
              ))}
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">No listing fees received yet.</p>
          )}
          <p className="text-xs text-muted-foreground">
            Featured placements and advertising aren’t offered yet, so there is no revenue to show
            for them.
          </p>
        </Section>
      )}
    </div>
  );
}
