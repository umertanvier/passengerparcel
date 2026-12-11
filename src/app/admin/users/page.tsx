import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { io } from "next/cache";
import { PageSkeleton } from "@/components/dashboard/page-skeleton";
import { fieldClass } from "@/components/admin/action-form";
import { Empty, PageHeader, Pill, dateOnly } from "@/components/admin/ui";
import { Button } from "@/components/ui/button";
import { getDb } from "@/db";
import { requireStaff } from "@/server/admin/guard";
import { roleLabel } from "@/server/auth/permissions";
import { isSuspended, searchUsers } from "@/server/moderation/service";

export const metadata: Metadata = { title: "Users" };

export default function AdminUsersPage(props: PageProps<"/admin/users">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Users searchParams={props.searchParams} />
    </Suspense>
  );
}

async function Users({
  searchParams,
}: {
  searchParams: PageProps<"/admin/users">["searchParams"];
}) {
  await requireStaff("/admin/users", "user:ban");
  const sp = await searchParams;
  const q = typeof sp.q === "string" ? sp.q.slice(0, 100) : "";
  await io();
  const now = new Date();
  const users = await searchUsers(getDb(), { q, limit: 50 });

  return (
    <div className="space-y-6">
      <PageHeader
        title="Users"
        description="Search by name or email. Open a user to suspend them or see their listings and reports."
      />
      <form className="flex gap-2" role="search">
        <input
          name="q"
          defaultValue={q}
          placeholder="Name or email"
          aria-label="Search users"
          className={`${fieldClass} max-w-xs`}
        />
        <Button type="submit" size="lg">
          Search
        </Button>
      </form>
      {users.length === 0 ? (
        <Empty>No users match.</Empty>
      ) : (
        <ul className="divide-y rounded-2xl border bg-white">
          {users.map((u) => (
            <li key={u.id}>
              <Link
                href={`/admin/users/${u.id}`}
                className="flex flex-wrap items-center justify-between gap-3 p-4 hover:bg-muted/40"
              >
                <div className="min-w-0">
                  <p className="font-medium text-navy">{u.name}</p>
                  <p className="truncate text-sm text-muted-foreground">
                    {u.email} · joined {dateOnly.format(u.createdAt)} · {u.listings} listing
                    {u.listings === 1 ? "" : "s"}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  {u.role !== "user" && <Pill tone="info">{roleLabel(u.role)}</Pill>}
                  {!u.emailVerified && <Pill>Email not confirmed</Pill>}
                  {u.openReports > 0 && (
                    <Pill tone="danger">
                      {u.openReports} open report{u.openReports === 1 ? "" : "s"}
                    </Pill>
                  )}
                  {isSuspended(u, now) && <Pill tone="danger">Suspended</Pill>}
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
