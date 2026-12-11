import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { io } from "next/cache";
import { PageSkeleton } from "@/components/dashboard/page-skeleton";
import { ActionForm, fieldClass } from "@/components/admin/action-form";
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
import { hasPermission, roleLabel, ROLE_NAMES } from "@/server/auth/permissions";
import { requireStaff } from "@/server/admin/guard";
import { getUserForStaff, isSuspended, REPORT_REASONS } from "@/server/moderation/service";
import { setRoleAction, suspendUserAction, unsuspendUserAction } from "../../actions";

export const metadata: Metadata = { title: "User" };

export default function AdminUserPage(props: PageProps<"/admin/users/[id]">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <UserDetail params={props.params} />
    </Suspense>
  );
}

async function UserDetail({ params }: { params: PageProps<"/admin/users/[id]">["params"] }) {
  const staff = await requireStaff("/admin/users", "user:ban");
  const { id } = await params;
  await io();
  const now = new Date();
  const data = await getUserForStaff(getDb(), id.slice(0, 64));
  if (!data) notFound();
  const { user: u, listings, reports, history } = data;
  const suspended = isSuspended(u, now);
  const self = u.id === staff.id;
  const canSuspend = !self && (u.role === "user" || staff.role === "admin");

  return (
    <div className="space-y-10">
      <div className="space-y-3">
        <Link href="/admin/users" className="text-sm text-muted-foreground hover:text-navy">
          ← All users
        </Link>
        <PageHeader
          title={u.name}
          description={`${u.email} · joined ${dateOnly.format(u.createdAt)}`}
        />
        <div className="flex flex-wrap gap-2">
          <Pill tone={u.role === "user" ? "muted" : "info"}>{roleLabel(u.role)}</Pill>
          <Pill tone={u.emailVerified ? "ok" : "muted"}>
            {u.emailVerified ? "Email confirmed" : "Email not confirmed"}
          </Pill>
          {suspended && (
            <Pill tone="danger">
              Suspended{" "}
              {u.banExpires ? `until ${dateTime.format(u.banExpires)}` : "with no end date"}
            </Pill>
          )}
        </div>
        {suspended && u.banReason && (
          <p className="text-sm text-muted-foreground">Reason: {u.banReason}</p>
        )}
      </div>

      <Section title="Account actions">
        <div className="flex flex-wrap items-start gap-2">
          {self ? (
            <p className="text-sm text-muted-foreground">This is your account.</p>
          ) : suspended ? (
            <ActionForm
              label="Lift suspension"
              action={unsuspendUserAction.bind(null, u.id)}
              description="Their listings become visible again and they can sign in."
            />
          ) : canSuspend ? (
            <ActionForm
              label="Suspend"
              variant="destructive"
              reasonPlaceholder="e.g. Confirmed scam reports"
              description="Signs them out, blocks sign-in, hides their listings and stops their alerts. Nothing is deleted, so it can be undone."
              action={suspendUserAction.bind(null, u.id)}
            >
              <div className="space-y-1">
                <label htmlFor="suspend-days" className="text-xs font-medium text-navy">
                  How long
                </label>
                <select id="suspend-days" name="days" defaultValue="7" className={fieldClass}>
                  <option value="1">1 day</option>
                  <option value="7">7 days</option>
                  <option value="30">30 days</option>
                  <option value="90">90 days</option>
                  <option value="">No end date</option>
                </select>
              </div>
            </ActionForm>
          ) : (
            <p className="text-sm text-muted-foreground">
              Only an admin can suspend a staff account.
            </p>
          )}
          {hasPermission(staff.role, "user:set-role") && !self && (
            <ActionForm
              label="Change role"
              description="Moderators review listings and reports and can suspend users. Content reviewers edit Travel Help only. Admins can do everything, including settings, fees and roles."
              action={setRoleAction.bind(null, u.id)}
            >
              <div className="space-y-1">
                <label htmlFor="role" className="text-xs font-medium text-navy">
                  New role
                </label>
                <select id="role" name="role" defaultValue={u.role} className={fieldClass}>
                  {ROLE_NAMES.map((r) => (
                    <option key={r} value={r}>
                      {roleLabel(r)}
                    </option>
                  ))}
                </select>
              </div>
            </ActionForm>
          )}
        </div>
      </Section>

      <Section title={`Listings (${listings.length})`}>
        {listings.length === 0 ? (
          <Empty>No listings.</Empty>
        ) : (
          <ul className="divide-y rounded-2xl border bg-white">
            {listings.map((l) => (
              <li
                key={l.id}
                className="flex flex-wrap items-center justify-between gap-2 p-3 text-sm"
              >
                <Link
                  href={`/admin/listings?q=${encodeURIComponent(l.slug)}`}
                  className="text-navy underline-offset-2 hover:underline"
                >
                  {l.origin} → {l.destination} · {dateOnly.format(new Date(l.departureDate))}
                </Link>
                <span className="flex items-center gap-2">
                  {l.openReports > 0 && (
                    <Pill tone="danger">
                      {l.openReports} report{l.openReports === 1 ? "" : "s"}
                    </Pill>
                  )}
                  <ListingStatusBadge status={l.status} />
                </span>
              </li>
            ))}
          </ul>
        )}
      </Section>

      <Section title={`Reports about them or their listings (${reports.length})`}>
        {reports.length === 0 ? (
          <Empty>No reports.</Empty>
        ) : (
          <ul className="divide-y rounded-2xl border bg-white text-sm">
            {reports.map((r) => (
              <li key={r.id} className="space-y-1 p-3">
                <div className="flex flex-wrap justify-between gap-2">
                  <span className="font-medium text-navy">{REPORT_REASONS[r.reason]}</span>
                  <Pill tone={r.status === "open" ? "danger" : "muted"}>{r.status}</Pill>
                </div>
                <p className="text-muted-foreground">
                  {r.targetLabel} · {dateTime.format(r.createdAt)}
                </p>
                {r.details && <p className="text-navy">{r.details}</p>}
              </li>
            ))}
          </ul>
        )}
      </Section>

      <Section title="Staff actions on this account">
        {history.length === 0 ? (
          <Empty>None yet.</Empty>
        ) : (
          <ul className="divide-y rounded-2xl border bg-white text-sm">
            {history.map((h) => (
              <li key={h.id} className="p-3">
                <span className="font-medium text-navy">{h.action}</span> by {h.actorEmail} ·{" "}
                {dateTime.format(h.createdAt)}
                {h.reason && <p className="text-muted-foreground">{h.reason}</p>}
              </li>
            ))}
          </ul>
        )}
      </Section>
    </div>
  );
}
