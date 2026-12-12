"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  BellIcon,
  LayoutDashboardIcon,
  LuggageIcon,
  MessagesSquareIcon,
  ReceiptIcon,
  ShieldIcon,
  StarIcon,
  UserRoundIcon,
} from "lucide-react";
import { cn } from "@/lib/utils";

const items = [
  { href: "/dashboard", label: "Overview", icon: LayoutDashboardIcon },
  { href: "/dashboard/listings", label: "My listings", icon: LuggageIcon },
  { href: "/dashboard/messages", label: "Messages", icon: MessagesSquareIcon },
  { href: "/dashboard/saved", label: "Saved", icon: StarIcon },
  { href: "/dashboard/alerts", label: "Alerts", icon: BellIcon },
  { href: "/dashboard/payments", label: "Payments", icon: ReceiptIcon },
  { href: "/dashboard/profile", label: "Profile", icon: UserRoundIcon },
  { href: "/dashboard/security", label: "Account security", icon: ShieldIcon },
];

/** Highlights the current section. Needs a <Suspense> parent (see DashboardNavLinks). */
export function DashboardNav({ unread = 0 }: { unread?: number }) {
  return <DashboardNavLinks pathname={usePathname()} unread={unread} />;
}

/** The links alone; with `pathname` null (Suspense fallback), nothing is highlighted. */
export function DashboardNavLinks({
  pathname,
  unread = 0,
}: {
  pathname: string | null;
  /** Conversations with unread messages. */
  unread?: number;
}) {
  return (
    <nav
      aria-label="Dashboard"
      className="flex [scrollbar-width:none] gap-1 overflow-x-auto lg:flex-col"
    >
      {items.map(({ href, label, icon: Icon }) => {
        const active =
          pathname !== null &&
          (href === "/dashboard" ? pathname === href : pathname.startsWith(href));
        return (
          <Link
            key={href}
            href={href}
            aria-current={active ? "page" : undefined}
            className={cn(
              "flex shrink-0 items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors",
              active
                ? "bg-navy text-white"
                : "text-muted-foreground hover:bg-muted hover:text-navy",
            )}
          >
            <Icon className="size-4" aria-hidden="true" />
            {label}
            {href === "/dashboard/messages" && unread > 0 && (
              <span
                className={cn(
                  "ml-auto inline-flex min-w-5 items-center justify-center rounded-full px-1.5 text-xs font-semibold",
                  active ? "bg-white text-navy" : "bg-sky text-white",
                )}
              >
                {unread > 99 ? "99+" : unread}
                <span className="sr-only"> unread</span>
              </span>
            )}
          </Link>
        );
      })}
    </nav>
  );
}
