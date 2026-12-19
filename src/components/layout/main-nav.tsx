"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { mainNav } from "@/config/brand.config";
import { cn } from "@/lib/utils";

/** True when `pathname` is the link's page or one of its sub-pages. */
export function isActivePath(pathname: string | null, href: string) {
  if (!pathname) return false;
  if (href === "/") return pathname === "/";
  return pathname === href || pathname.startsWith(`${href}/`);
}

/** The main navigation with the current page marked. */
export function MainNav() {
  return <MainNavLinks pathname={usePathname()} />;
}

/**
 * The desktop navigation: real links in a slim pill rail. The current page
 * gets a white pill. Rendered on the server (also as the Suspense fallback,
 * with no page marked), so every link is in the HTML for search engines.
 */
export function MainNavLinks({ pathname }: { pathname: string | null }) {
  return (
    <nav aria-label="Main" className="hidden justify-self-center lg:block">
      <ul className="flex items-center gap-0.5 rounded-full border border-white/10 bg-white/[0.04] p-1 shadow-[inset_0_1px_0_rgba(255,255,255,0.06)]">
        {mainNav.map((item) => {
          const active = isActivePath(pathname, item.href);
          return (
            <li key={item.href}>
              <Link
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex h-9 items-center rounded-full px-3 text-[13.5px] font-medium whitespace-nowrap transition-[color,background-color,box-shadow] duration-200 ease-out outline-none focus-visible:ring-2 focus-visible:ring-sky/80 focus-visible:ring-offset-2 focus-visible:ring-offset-navy-deep xl:px-4",
                  active
                    ? "bg-white text-navy shadow-[0_6px_18px_-8px_rgba(56,163,224,0.75)]"
                    : "text-white/72 hover:bg-white/[0.08] hover:text-white",
                )}
              >
                {item.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
