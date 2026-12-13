import type { Metadata } from "next";
import { Suspense, type ReactNode } from "react";
import { AdminNav, AdminNavLinks } from "@/components/admin/admin-nav";
import { AdminToaster } from "@/components/admin/toaster";
import { getCurrentUser } from "@/server/auth";
import { getDb } from "@/db";
import { badgeCount } from "@/server/badge-count";
import { countTicketsByStatus } from "@/server/support/service";
import { hasPermission, isStaff, type Permission } from "@/server/auth/permissions";
import type { AdminNavItem } from "@/components/admin/admin-nav";

export const metadata: Metadata = {
  title: { default: "Admin", template: "%s · Admin" },
  robots: { index: false, follow: false },
};

export default function AdminLayout({ children }: { children: ReactNode }) {
  return (
    <div className="mx-auto grid w-full max-w-7xl flex-1 grid-cols-[minmax(0,1fr)] gap-8 px-4 py-8 sm:px-6 lg:grid-cols-[220px_minmax(0,1fr)] lg:px-8 lg:py-12">
      <aside className="min-w-0">
        <Suspense fallback={null}>
          <Sidebar />
        </Suspense>
      </aside>
      <div className="min-w-0">
        <AdminToaster />
        {children}
      </div>
    </div>
  );
}

/** The same permission each page checks with requireStaff. */
const PAGES: (AdminNavItem & { permission: Permission })[] = [
  { href: "/admin", label: "Overview", permission: "listing:moderate" },
  { href: "/admin/moderation", label: "Review & reports", permission: "listing:moderate" },
  { href: "/admin/support", label: "Customer Support", permission: "support:manage" },
  { href: "/admin/listings", label: "Listings", permission: "listing:moderate" },
  { href: "/admin/users", label: "Users", permission: "user:ban" },
  { href: "/admin/demand", label: "Demand", permission: "listing:moderate" },
  { href: "/admin/help", label: "Travel Help", permission: "help:edit" },
  { href: "/admin/revenue", label: "Revenue", permission: "settings:manage" },
  { href: "/admin/settings", label: "Settings", permission: "settings:manage" },
  { href: "/admin/audit", label: "Audit log", permission: "listing:moderate" },
];

const ROLE_TITLES: Record<string, string> = {
  admin: "Admin",
  moderator: "Moderator",
  content_reviewer: "Content reviewer",
};

/** Pages check access themselves; the nav only shows for staff. */
async function Sidebar() {
  const user = await getCurrentUser();
  if (!user || !isStaff(user.role)) return null;
  const staff = { id: user.id, email: user.email, role: user.role };
  const open = hasPermission(user.role, "support:manage")
    ? await badgeCount(countTicketsByStatus(getDb(), staff).then((c) => c.open))
    : 0;
  const items = PAGES.filter((p) => hasPermission(user.role, p.permission)).map(
    ({ href, label }) => ({
      href,
      label,
      badge: href === "/admin/support" && open > 0 ? open : undefined,
    }),
  );
  return (
    <div className="space-y-3">
      <p className="hidden px-3 text-xs font-semibold tracking-wide text-muted-foreground uppercase lg:block">
        {ROLE_TITLES[user.role ?? ""] ?? "Staff"}
      </p>
      <Suspense fallback={<AdminNavLinks pathname={null} items={items} />}>
        <AdminNav items={items} />
      </Suspense>
    </div>
  );
}
