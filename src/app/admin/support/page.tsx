import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { io } from "next/cache";
import { fieldClass } from "@/components/admin/action-form";
import { Empty, PageHeader } from "@/components/admin/ui";
import { PageSkeleton } from "@/components/dashboard/page-skeleton";
import { TicketPriority, TicketStatus } from "@/components/support/ticket-badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { getDb } from "@/db";
import { timeAgo } from "@/lib/format";
import {
  categoryLabel,
  PRIORITY_LABELS,
  STATUS_LABELS,
  SUPPORT_CATEGORIES,
  SUPPORT_PRIORITIES,
  SUPPORT_STATUSES,
} from "@/lib/support";
import { cn } from "@/lib/utils";
import { requireStaff } from "@/server/admin/guard";
import { countTicketsByStatus, listTickets } from "@/server/support/service";

export const metadata: Metadata = { title: "Customer Support" };

type Props = PageProps<"/admin/support">;

export default function AdminSupportPage(props: Props) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Tickets searchParams={props.searchParams} />
    </Suspense>
  );
}

const one = (v: string | string[] | undefined) => (typeof v === "string" ? v : "");

async function Tickets({ searchParams }: Pick<Props, "searchParams">) {
  const staff = await requireStaff("/admin/support", "support:manage");
  const sp = await searchParams;
  const f = {
    q: one(sp.q).slice(0, 100),
    status: one(sp.status),
    category: one(sp.category),
    priority: one(sp.priority),
  };
  await io();
  const now = new Date();
  const [list, counts] = await Promise.all([
    listTickets(getDb(), staff, { ...f, page: Number(one(sp.page)) || 1 }),
    countTicketsByStatus(getDb(), staff),
  ]);
  const href = (change: Partial<typeof f> & { page?: number }) => {
    const p = new URLSearchParams();
    for (const [k, v] of Object.entries({ ...f, ...change })) if (v) p.set(k, String(v));
    return `/admin/support${p.size ? `?${p}` : ""}`;
  };
  const all = SUPPORT_STATUSES.reduce((n, s) => n + counts[s], 0);
  const filtered = Boolean(f.q || f.status || f.category || f.priority);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Customer Support"
        description="Every request from the contact page. Tickets waiting on us come first, most urgent at the top."
      />

      <nav aria-label="Filter by status" className="flex flex-wrap gap-2">
        {[{ id: "", label: "All", n: all }]
          .concat(SUPPORT_STATUSES.map((s) => ({ id: s, label: STATUS_LABELS[s], n: counts[s] })))
          .map((s) => {
            const on = f.status === s.id;
            return (
              <Link
                key={s.id}
                href={href({ status: s.id })}
                aria-current={on ? "page" : undefined}
                className={cn(
                  "inline-flex min-h-10 items-center gap-2 rounded-xl border px-3.5 text-sm font-medium transition-colors",
                  on ? "border-navy bg-navy text-white" : "bg-white text-navy hover:bg-muted",
                )}
              >
                {s.label}
                <span
                  className={cn("tabular-nums", on ? "text-white/75" : "text-muted-foreground")}
                >
                  {s.n}
                </span>
              </Link>
            );
          })}
      </nav>

      <form
        role="search"
        className="grid gap-2 sm:grid-cols-2 xl:grid-cols-[minmax(0,1fr)_13rem_9rem_auto]"
      >
        {f.status && <input type="hidden" name="status" value={f.status} />}
        <input
          name="q"
          defaultValue={f.q}
          placeholder="Ticket ID, name, email or words"
          aria-label="Search tickets"
          className={fieldClass}
        />
        <select
          name="category"
          defaultValue={f.category}
          aria-label="Category"
          className={fieldClass}
        >
          <option value="">Any category</option>
          {SUPPORT_CATEGORIES.map((c) => (
            <option key={c.id} value={c.id}>
              {c.label}
            </option>
          ))}
        </select>
        <select
          name="priority"
          defaultValue={f.priority}
          aria-label="Priority"
          className={fieldClass}
        >
          <option value="">Any priority</option>
          {SUPPORT_PRIORITIES.map((p) => (
            <option key={p} value={p}>
              {PRIORITY_LABELS[p]}
            </option>
          ))}
        </select>
        <div className="flex gap-2">
          <Button type="submit" size="lg">
            Search
          </Button>
          {filtered && (
            <Link
              href="/admin/support"
              className={buttonVariants({ size: "lg", variant: "outline" })}
            >
              Clear
            </Link>
          )}
        </div>
      </form>

      {list.rows.length === 0 ? (
        <Empty>{filtered ? "No tickets match." : "No support tickets yet."}</Empty>
      ) : (
        <ul className="divide-y overflow-hidden rounded-2xl border bg-white">
          {list.rows.map((t) => {
            const guest = !t.memberEmail && t.guestEmail;
            return (
              <li key={t.reference}>
                <Link
                  href={`/admin/support/${t.reference}`}
                  className="grid gap-x-5 gap-y-2 px-4 py-4 transition-colors hover:bg-muted/50 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-center"
                >
                  <span className="min-w-0">
                    <span className="block truncate font-semibold text-navy">{t.subject}</span>
                    <span className="block text-sm break-words text-muted-foreground">
                      {t.memberName ?? t.guestName ?? "Deleted account"}
                      {(t.memberEmail ?? t.guestEmail) && ` · ${t.memberEmail ?? t.guestEmail}`}
                      {guest && " (guest)"}
                    </span>
                    <span className="block text-xs text-muted-foreground">
                      {t.reference} · {categoryLabel(t.category)} · sent {timeAgo(t.createdAt, now)}{" "}
                      · {t.lastMessageBy === "staff" ? "we replied" : "they wrote"}{" "}
                      {timeAgo(t.lastMessageAt, now)}
                    </span>
                  </span>
                  <span className="flex flex-wrap items-center gap-3 lg:justify-end">
                    <TicketPriority priority={t.priority} />
                    <TicketStatus status={t.status} />
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}

      {list.pages > 1 && (
        <nav aria-label="Pages" className="flex items-center justify-between text-sm">
          {list.page > 1 ? (
            <Link href={href({ page: list.page - 1 })} className="font-medium text-sky-ink">
              ← Previous
            </Link>
          ) : (
            <span />
          )}
          <span className="text-muted-foreground">
            Page {list.page} of {list.pages} · {list.total} tickets
          </span>
          {list.page < list.pages ? (
            <Link href={href({ page: list.page + 1 })} className="font-medium text-sky-ink">
              Next →
            </Link>
          ) : (
            <span />
          )}
        </nav>
      )}
    </div>
  );
}
