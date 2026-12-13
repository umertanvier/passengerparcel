import type { Metadata } from "next";
import { Suspense, type ReactNode } from "react";
import { DashboardNav, DashboardNavLinks } from "@/components/dashboard/dashboard-nav";
import { getDb } from "@/db";
import { getCurrentUser } from "@/server/auth";
import { badgeCount } from "@/server/badge-count";
import { countUnread } from "@/server/messaging/service";
import { countUnreadReplies } from "@/server/support/service";

export const metadata: Metadata = {
  title: { default: "Dashboard", template: "%s · Dashboard" },
  robots: { index: false },
};

export default function DashboardLayout({ children }: { children: ReactNode }) {
  return (
    <div className="mx-auto grid w-full max-w-7xl flex-1 grid-cols-[minmax(0,1fr)] gap-8 px-4 py-8 sm:px-6 lg:grid-cols-[220px_minmax(0,1fr)] lg:px-8 lg:py-12">
      <aside className="min-w-0">
        {/* usePathname suspends on routes with request-time params, e.g. /listings/[id]/edit. */}
        <Suspense fallback={<DashboardNavLinks pathname={null} />}>
          <NavWithUnread />
        </Suspense>
      </aside>
      <div className="min-w-0">{children}</div>
    </div>
  );
}

async function NavWithUnread() {
  const user = await getCurrentUser();
  if (!user) return <DashboardNav />;
  const [messages, support] = await Promise.all([
    badgeCount(countUnread(getDb(), user.id)),
    badgeCount(countUnreadReplies(getDb(), user.id)),
  ]);
  return (
    <DashboardNav badges={{ "/dashboard/messages": messages, "/dashboard/support": support }} />
  );
}
