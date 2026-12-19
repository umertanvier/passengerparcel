import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { io } from "next/cache";
import { PageSkeleton } from "@/components/dashboard/page-skeleton";
import { ActionForm, fieldClass } from "@/components/admin/action-form";
import {
  Empty,
  ListingStatusBadge,
  PageHeader,
  Pill,
  dateOnly,
  dateTime,
} from "@/components/admin/ui";
import { Button } from "@/components/ui/button";
import { getDb } from "@/db";
import { STATUS_LABELS, canTransition, type ListingStatus } from "@/lib/listing-rules";
import { requireStaff } from "@/server/admin/guard";
import { getListingHistory, searchListingsForStaff } from "@/server/moderation/service";
import { listingAction } from "../actions";

export const metadata: Metadata = { title: "Listings" };

export default function AdminListingsPage(props: PageProps<"/admin/listings">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Listings searchParams={props.searchParams} />
    </Suspense>
  );
}

const STATUSES = Object.keys(STATUS_LABELS) as ListingStatus[];

async function Listings({
  searchParams,
}: {
  searchParams: PageProps<"/admin/listings">["searchParams"];
}) {
  await requireStaff("/admin/listings", "listing:moderate");
  const sp = await searchParams;
  const q = typeof sp.q === "string" ? sp.q.slice(0, 100) : "";
  const status = STATUSES.find((s) => s === sp.status);
  await io();
  const db = getDb();
  const rows = await searchListingsForStaff(db, { q, status, limit: 50 });
  // One match: show its history too.
  const history = rows.length === 1 ? await getListingHistory(db, rows[0].id) : null;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Listings"
        description="Every listing, in any status. Search by city, link slug or publisher email."
      />

      <form className="flex flex-wrap gap-2" role="search">
        <input
          name="q"
          defaultValue={q}
          placeholder="City, slug or email"
          aria-label="Search listings"
          className={`${fieldClass} max-w-xs`}
        />
        <select
          name="status"
          defaultValue={status ?? ""}
          aria-label="Status"
          className={`${fieldClass} w-auto`}
        >
          <option value="">Any status</option>
          {STATUSES.map((s) => (
            <option key={s} value={s}>
              {STATUS_LABELS[s]}
            </option>
          ))}
        </select>
        <Button type="submit" size="lg">
          Search
        </Button>
      </form>

      {rows.length === 0 ? (
        <Empty>No listings match.</Empty>
      ) : (
        <ul className="space-y-3">
          {rows.map((l) => (
            <li key={l.id} className="space-y-3 rounded-2xl border bg-white p-4">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="font-medium text-navy">
                    {l.kind === "request" && <>Parcel request · </>}
                    {l.origin} → {l.destination} · {l.kind === "request" && "needed by "}
                    {dateOnly.format(new Date(l.departureDate))}
                  </p>
                  <p className="truncate text-sm text-muted-foreground">
                    {l.capacityKg} kg ·{" "}
                    <Link
                      href={`/admin/users/${l.publisherId}`}
                      className="underline-offset-2 hover:underline"
                    >
                      {l.publisherEmail}
                    </Link>{" "}
                    · created {dateOnly.format(l.createdAt)} · {l.slug}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {l.isDemo && <Pill>Sample</Pill>}
                  {l.publisherBanned && <Pill tone="danger">Publisher suspended</Pill>}
                  {l.openReports > 0 && (
                    <Pill tone="danger">
                      {l.openReports} open report{l.openReports === 1 ? "" : "s"}
                    </Pill>
                  )}
                  <ListingStatusBadge status={l.status} />
                </div>
              </div>
              <div className="flex flex-wrap items-start gap-2">
                {["published", "paused", "expired"].includes(l.status) && (
                  <Link
                    href={`${l.kind === "request" ? "/parcels" : "/listings"}/${l.slug}`}
                    className="inline-flex h-7 items-center rounded-lg border px-2.5 text-sm hover:bg-muted"
                  >
                    View public page
                  </Link>
                )}
                {l.status === "pending_moderation" && (
                  <Link
                    href="/admin/moderation"
                    className="inline-flex h-7 items-center rounded-lg border px-2.5 text-sm hover:bg-muted"
                  >
                    Review it
                  </Link>
                )}
                {canTransition(l.status, "pending_moderation", "admin") && (
                  <ActionForm
                    label="Hold for review"
                    description="Hides it until someone approves it. The publisher can’t undo this."
                    action={listingAction.bind(null, l.id, "hold")}
                  />
                )}
                {canTransition(l.status, "published", "admin") &&
                  l.status !== "pending_moderation" && (
                    <ActionForm
                      label="Restore"
                      description="Puts it back live (it still ends after its departure date)."
                      action={listingAction.bind(null, l.id, "restore")}
                    />
                  )}
                {canTransition(l.status, "removed_by_admin", "admin") &&
                  l.status !== "pending_moderation" && (
                    <ActionForm
                      label="Remove"
                      variant="destructive"
                      reasonLabel="Reason (sent to the publisher and kept in the audit log)"
                      description="Takes it down and emails the publisher. Fees aren’t refunded for listings that were live."
                      action={listingAction.bind(null, l.id, "remove")}
                    />
                  )}
              </div>
            </li>
          ))}
        </ul>
      )}
      {rows.length === 50 && (
        <p className="text-sm text-muted-foreground">
          Showing the newest 50. Narrow the search to see more.
        </p>
      )}

      {history && (
        <section className="space-y-2">
          <h2 className="text-lg font-semibold text-navy">History</h2>
          <ol className="divide-y rounded-2xl border bg-white text-sm">
            {history.map((h) => (
              <li key={h.id} className="flex flex-wrap justify-between gap-2 p-3">
                <span className="text-navy">
                  {h.fromStatus ? `${STATUS_LABELS[h.fromStatus]} → ` : ""}
                  {STATUS_LABELS[h.toStatus]}{" "}
                  <span className="text-muted-foreground">
                    by {h.actorType === "admin" ? "staff" : h.actorType}
                  </span>
                  {h.reason && <span className="block text-muted-foreground">{h.reason}</span>}
                </span>
                <span className="text-muted-foreground">{dateTime.format(h.createdAt)}</span>
              </li>
            ))}
          </ol>
        </section>
      )}
    </div>
  );
}
