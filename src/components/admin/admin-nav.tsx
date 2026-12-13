"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  BarChart3Icon,
  FlagIcon,
  GaugeIcon,
  LifeBuoyIcon,
  LuggageIcon,
  MessageCircleQuestionMarkIcon,
  ReceiptIcon,
  ScrollTextIcon,
  SettingsIcon,
  UsersIcon,
} from "lucide-react";
import { cn } from "@/lib/utils";

/** Each page checks the same permission on the server (see ADMIN_PAGES). */
const icons = {
  "/admin": GaugeIcon,
  "/admin/moderation": FlagIcon,
  "/admin/support": MessageCircleQuestionMarkIcon,
  "/admin/listings": LuggageIcon,
  "/admin/users": UsersIcon,
  "/admin/demand": BarChart3Icon,
  "/admin/help": LifeBuoyIcon,
  "/admin/revenue": ReceiptIcon,
  "/admin/settings": SettingsIcon,
  "/admin/audit": ScrollTextIcon,
} as const;

export type AdminNavItem = {
  href: keyof typeof icons;
  label: string;
  /** Things waiting for staff. */
  badge?: number;
};

export function AdminNav({ items }: { items: AdminNavItem[] }) {
  return <AdminNavLinks pathname={usePathname()} items={items} />;
}

export function AdminNavLinks({
  pathname,
  items,
}: {
  pathname: string | null;
  items: AdminNavItem[];
}) {
  return (
    <nav
      aria-label="Admin"
      className="flex [scrollbar-width:none] gap-1 overflow-x-auto lg:flex-col"
    >
      {items.map(({ href, label, badge }) => {
        const Icon = icons[href];
        const active =
          pathname !== null && (href === "/admin" ? pathname === href : pathname.startsWith(href));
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
            {badge !== undefined && (
              <span
                className={cn(
                  "relative ml-auto inline-flex min-w-5 items-center justify-center rounded-full px-1.5 text-xs font-semibold",
                  active ? "bg-white text-navy" : "bg-sky-ink text-white",
                )}
              >
                {badge > 99 ? "99+" : badge}
                <span className="sr-only"> open</span>
              </span>
            )}
          </Link>
        );
      })}
    </nav>
  );
}
