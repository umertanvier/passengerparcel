import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { io } from "next/cache";
import { PageSkeleton } from "@/components/dashboard/page-skeleton";
import { Empty, PageHeader, dateTime } from "@/components/admin/ui";
import { getDb } from "@/db";
import { requireStaff } from "@/server/admin/guard";
import { AUDIT_PAGE_SIZE, listAuditLog } from "@/server/moderation/service";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Audit log" };

const FILTERS = [
  ["", "Everything"],
  ["listing", "Listings"],
  ["report", "Reports"],
  ["user", "Users"],
  ["payment", "Payments"],
  ["risk_rule", "Risk rules"],
  ["country", "Countries"],
  ["route", "Routes"],
  ["fees", "Fees"],
  ["help", "Travel Help"],
  ["conversation", "Conversations read"],
  ["message", "Messages hidden"],
] as const;

export default function AuditPage(props: PageProps<"/admin/audit">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Audit searchParams={props.searchParams} />
    </Suspense>
  );
}

async function Audit({
  searchParams,
}: {
  searchParams: PageProps<"/admin/audit">["searchParams"];
}) {
  await requireStaff("/admin/audit", "listing:moderate");
  const sp = await searchParams;
  const action = FILTERS.find(([k]) => k === sp.action)?.[0] ?? "";
  const page = Math.max(1, Math.min(1000, Number(sp.page) || 1));
  await io();
  const rows = await listAuditLog(getDb(), { page, action: action || undefined });
  const hasMore = rows.length > AUDIT_PAGE_SIZE;
  const href = (p: number) =>
    `/admin/audit?${new URLSearchParams({ ...(action ? { action } : {}), page: String(p) })}`;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Audit log"
        description="Every staff action, newest first. Entries can’t be edited or deleted from the app."
      />
      <nav aria-label="Filter" className="flex flex-wrap gap-1">
        {FILTERS.map(([k, label]) => (
          <Link
            key={k}
            href={k ? `/admin/audit?action=${k}` : "/admin/audit"}
            aria-current={k === action ? "page" : undefined}
            className={cn(
              "rounded-lg px-3 py-1.5 text-sm",
              k === action
                ? "bg-navy text-white"
                : "border bg-white text-muted-foreground hover:bg-muted",
            )}
          >
            {label}
          </Link>
        ))}
      </nav>
      {rows.length === 0 ? (
        <Empty>No entries.</Empty>
      ) : (
        <ol className="divide-y rounded-2xl border bg-white text-sm">
          {rows.slice(0, AUDIT_PAGE_SIZE).map((a) => {
            return (
              <li key={a.id} className="space-y-1 p-3">
                <div className="flex flex-wrap justify-between gap-2">
                  <span>
                    <span className="font-mono text-xs font-semibold text-navy">{a.action}</span>{" "}
                    <span className="text-muted-foreground">by {a.actorEmail}</span>
                  </span>
                  <time className="text-muted-foreground" dateTime={a.createdAt.toISOString()}>
                    {dateTime.format(a.createdAt)}
                  </time>
                </div>
                <p className="text-xs text-muted-foreground">
                  {a.targetType}{" "}
                  {a.targetType === "user" ? (
                    <Link
                      href={`/admin/users/${a.targetId}`}
                      className="font-mono underline-offset-2 hover:underline"
                    >
                      {a.targetId}
                    </Link>
                  ) : (
                    <span className="font-mono">{a.targetId}</span>
                  )}
                </p>
                {a.reason && <p className="text-navy">{a.reason}</p>}
                {a.details != null && (
                  <pre className="overflow-x-auto rounded-lg bg-muted/50 p-2 text-xs text-muted-foreground">
                    {JSON.stringify(a.details)}
                  </pre>
                )}
              </li>
            );
          })}
        </ol>
      )}
      <div className="flex justify-between text-sm">
        {page > 1 ? (
          <Link href={href(page - 1)} className="text-navy underline underline-offset-2">
            ← Newer
          </Link>
        ) : (
          <span />
        )}
        {hasMore && (
          <Link href={href(page + 1)} className="text-navy underline underline-offset-2">
            Older →
          </Link>
        )}
      </div>
    </div>
  );
}
