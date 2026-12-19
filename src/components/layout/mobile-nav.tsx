"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState, type ComponentType } from "react";
import {
  ArrowRightIcon,
  ChevronRightIcon,
  CompassIcon,
  HouseIcon,
  InfoIcon,
  LayoutDashboardIcon,
  LifeBuoyIcon,
  LogOutIcon,
  LuggageIcon,
  MenuIcon,
  MessagesSquareIcon,
  PackageIcon,
  PackagePlusIcon,
  RouteIcon,
  ShieldCheckIcon,
  ShieldIcon,
  StarIcon,
  UserRoundIcon,
  XIcon,
} from "lucide-react";
import { brand, mainNav } from "@/config/brand.config";
import { Sheet, SheetClose, SheetContent, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { authClient } from "@/lib/auth-client";
import { cn } from "@/lib/utils";
import { LogoMark } from "./logo";
import { isActivePath } from "./main-nav";
import { Avatar } from "./user-nav";

type Icon = ComponentType<{ className?: string }>;

const NAV_ICONS: Record<string, Icon> = {
  "/": HouseIcon,
  "/explore": CompassIcon,
  "/parcels": PackageIcon,
  "/how-it-works": RouteIcon,
  "/help": LifeBuoyIcon,
  "/about": InfoIcon,
};

const focusRing =
  "outline-none focus-visible:ring-2 focus-visible:ring-sky focus-visible:ring-offset-2";

export function MobileNav() {
  const [open, setOpen] = useState(false);

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger
        aria-label="Open menu"
        className="grid size-10 place-items-center rounded-full border border-white/15 bg-white/[0.06] text-white transition-colors duration-200 outline-none hover:bg-white/[0.12] focus-visible:ring-2 focus-visible:ring-sky/80 focus-visible:ring-offset-2 focus-visible:ring-offset-navy-deep lg:hidden"
      >
        <MenuIcon aria-hidden="true" className="size-5" />
      </SheetTrigger>
      <SheetContent
        side="right"
        showCloseButton={false}
        className="w-[88vw] gap-0 border-l-0 bg-white p-0 data-[side=right]:sm:max-w-sm"
      >
        <MenuBody close={() => setOpen(false)} />
      </SheetContent>
    </Sheet>
  );
}

/** Rendered only while the menu is open, so reading the path here never blocks a page. */
function MenuBody({ close }: { close: () => void }) {
  const pathname = usePathname();
  const router = useRouter();
  const { data: session } = authClient.useSession();
  const user = session?.user;
  const staff = user?.role === "admin" || user?.role === "moderator";

  async function signOut() {
    close();
    await authClient.signOut();
    router.push("/");
    router.refresh();
  }

  const account: { label: string; href: string; icon: Icon }[] = [
    { label: "Dashboard", href: "/dashboard", icon: LayoutDashboardIcon },
    { label: "My listings", href: "/dashboard/listings", icon: LuggageIcon },
    { label: "My requests", href: "/dashboard/parcels", icon: PackageIcon },
    { label: "Messages", href: "/dashboard/messages", icon: MessagesSquareIcon },
    { label: "Saved", href: "/dashboard/saved", icon: StarIcon },
    { label: "Profile", href: "/dashboard/profile", icon: UserRoundIcon },
    { label: "Security", href: "/dashboard/security", icon: ShieldIcon },
    ...(staff ? [{ label: "Admin", href: "/admin", icon: ShieldCheckIcon }] : []),
  ];

  return (
    <>
      {/* Navy masthead: brand, close, and who is signed in. */}
      <div className="relative overflow-hidden bg-linear-to-br from-navy to-navy-deep px-5 pt-5 pb-6 text-white">
        <span
          aria-hidden="true"
          className="absolute -top-16 -right-10 size-44 rounded-full bg-sky/20 blur-3xl"
        />
        <div className="relative flex items-center justify-between">
          <span className="flex items-center gap-2.5">
            <span className="rounded-[11px] bg-linear-to-br from-sky/70 via-white/20 to-white/5 p-px">
              <LogoMark className="block size-7 rounded-[10px]" />
            </span>
            <span className="font-heading text-base font-semibold tracking-tight">
              {brand.name}
            </span>
          </span>
          <SheetClose
            aria-label="Close menu"
            className={cn(
              "grid size-10 place-items-center rounded-full bg-white/10 text-white transition-colors hover:bg-white/20",
              focusRing,
              "focus-visible:ring-offset-navy",
            )}
          >
            <XIcon aria-hidden="true" className="size-4.5" />
          </SheetClose>
        </div>
        <SheetTitle className="relative mt-6 text-[11px] font-semibold tracking-[0.16em] text-sky uppercase">
          Menu
        </SheetTitle>
        {user ? (
          <div className="relative mt-3 flex items-center gap-3 rounded-2xl border border-white/10 bg-white/[0.06] p-3">
            <Avatar name={user.name} className="size-10 text-sm" />
            <span className="min-w-0">
              <span className="block truncate text-sm font-semibold">{user.name}</span>
              <span className="block truncate text-xs text-white/65">{user.email}</span>
            </span>
          </div>
        ) : (
          <p className="relative mt-2 text-sm leading-6 text-white/75">{brand.tagline}</p>
        )}
      </div>

      <div className="flex-1 overflow-y-auto px-3 py-4">
        <nav aria-label="Mobile">
          <ul className="space-y-1">
            {[{ label: "Home", href: "/" }, ...mainNav].map((item, i) => {
              const Icon = NAV_ICONS[item.href] ?? CompassIcon;
              const active = isActivePath(pathname, item.href);
              return (
                <li
                  key={item.href}
                  className="animate-in duration-300 fade-in-0 [animation-fill-mode:both] slide-in-from-right-3 motion-reduce:animate-none"
                  style={{ animationDelay: `${60 + i * 35}ms` }}
                >
                  <Link
                    href={item.href}
                    onClick={close}
                    aria-current={active ? "page" : undefined}
                    className={cn(
                      "group/row flex min-h-12 items-center gap-3 rounded-xl px-2.5 py-2 text-[15px] font-medium transition-colors duration-200",
                      focusRing,
                      active ? "bg-sky-mist text-navy" : "text-navy hover:bg-muted/70",
                    )}
                  >
                    <span
                      className={cn(
                        "grid size-9 place-items-center rounded-lg transition-colors",
                        active
                          ? "bg-navy text-white"
                          : "bg-sky-mist text-sky-ink group-hover/row:bg-white",
                      )}
                    >
                      <Icon aria-hidden="true" className="size-4.5" />
                    </span>
                    <span className="flex-1">{item.label}</span>
                    <ChevronRightIcon
                      aria-hidden="true"
                      className="size-4 text-muted-foreground transition-transform duration-200 group-hover/row:translate-x-0.5"
                    />
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>

        {user && (
          <section aria-labelledby="mobile-account-title" className="mt-6 px-1">
            <h2
              id="mobile-account-title"
              className="px-1.5 pb-2 text-[11px] font-semibold tracking-[0.14em] text-muted-foreground uppercase"
            >
              Your account
            </h2>
            <ul className="grid grid-cols-2 gap-2">
              {account.map(({ label, href, icon: Icon }) => {
                const active = pathname === href;
                return (
                  <li key={href}>
                    <Link
                      href={href}
                      onClick={close}
                      aria-current={active ? "page" : undefined}
                      className={cn(
                        "flex min-h-12 items-center gap-2.5 rounded-xl border px-3 py-2.5 text-sm font-medium text-navy transition-colors duration-200",
                        focusRing,
                        active
                          ? "border-sky/40 bg-sky-mist"
                          : "border-border/80 hover:border-sky/30 hover:bg-sky-mist/60",
                      )}
                    >
                      <Icon aria-hidden="true" className="size-4 shrink-0 text-sky-ink" />
                      {label}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </section>
        )}
      </div>

      {/* Actions stay at the bottom, within thumb reach. */}
      <div className="flex flex-col gap-2 border-t bg-white p-4">
        <Link
          href={user ? "/dashboard/listings/new" : "/register"}
          onClick={close}
          className={cn(
            "group/cta inline-flex h-12 items-center justify-center gap-2 rounded-full bg-navy text-[15px] font-semibold text-white shadow-[0_10px_24px_-12px_rgba(11,31,58,0.8)] transition-colors hover:bg-navy-deep",
            focusRing,
          )}
        >
          List your space
          <ArrowRightIcon
            aria-hidden="true"
            className="size-4 transition-transform group-hover/cta:translate-x-0.5"
          />
        </Link>
        <Link
          href="/dashboard/parcels/new"
          onClick={close}
          className={cn(
            "inline-flex h-12 items-center justify-center gap-2 rounded-full border border-amber-300 bg-amber-50 text-[15px] font-semibold text-navy transition-colors hover:bg-amber-100",
            focusRing,
          )}
        >
          <PackagePlusIcon aria-hidden="true" className="size-4 text-amber-700" /> Post a parcel
          request
        </Link>
        {user ? (
          <button
            type="button"
            onClick={signOut}
            className={cn(
              "inline-flex h-12 items-center justify-center gap-2 rounded-full border text-[15px] font-medium text-navy transition-colors hover:bg-muted",
              focusRing,
            )}
          >
            <LogOutIcon aria-hidden="true" className="size-4" /> Sign out
          </button>
        ) : (
          <Link
            href="/sign-in"
            onClick={close}
            className={cn(
              "inline-flex h-12 items-center justify-center rounded-full border text-[15px] font-medium text-navy transition-colors hover:bg-muted",
              focusRing,
            )}
          >
            Sign in
          </Link>
        )}
      </div>
    </>
  );
}
