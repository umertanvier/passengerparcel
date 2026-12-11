"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  BarChart3Icon,
  FlagIcon,
  GaugeIcon,
  LifeBuoyIcon,
  LuggageIcon,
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
  "/admin/listings": LuggageIcon,
  "/admin/users": UsersIcon,
  "/admin/demand": BarChart3Icon,
  "/admin/help": LifeBuoyIcon,
  "/admin/revenue": ReceiptIcon,
  "/admin/settings": SettingsIcon,
  "/admin/audit": ScrollTextIcon,
} as const;

export type AdminNavItem = { href: keyof typeof icons; label: string };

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
      {items.map(({ href, label }) => {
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
          </Link>
        );
      })}
    </nav>
  );
}
