"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowRightIcon,
  ChevronDownIcon,
  LayoutDashboardIcon,
  LogOutIcon,
  LuggageIcon,
  MessagesSquareIcon,
  PackageIcon,
  ShieldCheckIcon,
  ShieldIcon,
  StarIcon,
  UserRoundIcon,
} from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { authClient } from "@/lib/auth-client";
import { cn } from "@/lib/utils";

export function initials(name: string) {
  return (
    name
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((p) => p[0]!.toUpperCase())
      .join("") || "?"
  );
}

/** Round initials badge in the brand's sky gradient. */
export function Avatar({ name, className }: { name: string; className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "grid shrink-0 place-items-center rounded-full bg-linear-to-br from-sky to-sky-ink font-bold tracking-wide text-white ring-2 ring-white/15",
        className,
      )}
    >
      {initials(name)}
    </span>
  );
}

const itemClass =
  "gap-2.5 rounded-lg px-2.5 py-2 text-[13.5px] font-medium text-navy [&_svg]:text-muted-foreground focus:bg-sky-mist";
const sectionClass =
  "px-2.5 pt-2 pb-1 text-[10.5px] font-semibold tracking-[0.12em] text-muted-foreground/80 uppercase";

/** Desktop header actions: sign-in buttons, or the account menu when signed in. */
export function UserNav() {
  const router = useRouter();
  const { data, isPending } = authClient.useSession();

  if (isPending) {
    return <div className="h-10 w-44" aria-hidden="true" />;
  }

  if (!data) {
    return (
      <div className="flex items-center gap-1.5">
        <Link
          href="/sign-in"
          className="inline-flex h-10 items-center rounded-full px-3 text-sm font-medium whitespace-nowrap text-white/80 transition-colors duration-200 outline-none hover:bg-white/[0.08] hover:text-white focus-visible:ring-2 focus-visible:ring-sky/80 xl:px-4"
        >
          Sign in
        </Link>
        <Link
          href="/register"
          className="group/cta inline-flex h-10 items-center gap-1.5 rounded-full bg-white pr-3.5 pl-4.5 text-sm font-semibold whitespace-nowrap text-navy shadow-[0_8px_22px_-10px_rgba(56,163,224,0.8)] transition-[background-color,box-shadow] duration-200 outline-none hover:bg-sky-mist hover:shadow-[0_10px_26px_-10px_rgba(56,163,224,1)] focus-visible:ring-2 focus-visible:ring-sky/80 focus-visible:ring-offset-2 focus-visible:ring-offset-navy-deep"
        >
          Post a listing
          <ArrowRightIcon
            aria-hidden="true"
            className="size-3.5 transition-transform duration-200 group-hover/cta:translate-x-0.5"
          />
        </Link>
      </div>
    );
  }

  const { user } = data;
  const staff = user.role === "admin" || user.role === "moderator";

  async function signOut() {
    await authClient.signOut();
    router.push("/");
    router.refresh();
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger className="group/acct flex h-10 items-center gap-2.5 rounded-full border border-white/12 bg-white/[0.05] py-1 pr-3 pl-1 text-sm font-medium text-white transition-[background-color,border-color] duration-200 outline-none hover:border-white/22 hover:bg-white/[0.09] focus-visible:ring-2 focus-visible:ring-sky/80 focus-visible:ring-offset-2 focus-visible:ring-offset-navy-deep data-popup-open:border-white/25 data-popup-open:bg-white/[0.11]">
        <Avatar name={user.name} className="size-8 text-[11px]" />
        <span className="max-w-32 truncate">{user.name}</span>
        <ChevronDownIcon
          aria-hidden="true"
          className="size-3.5 text-white/55 transition-transform duration-200 group-data-popup-open/acct:rotate-180"
        />
        <span className="sr-only">, account menu</span>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="end"
        sideOffset={10}
        className="w-72 rounded-2xl p-1.5 shadow-[0_28px_60px_-24px_rgba(7,20,40,0.5)] ring-navy/10"
      >
        <DropdownMenuGroup>
          <DropdownMenuLabel className="relative mb-1 flex items-center gap-3 overflow-hidden rounded-xl bg-linear-to-br from-navy to-navy-deep p-3.5 text-white">
            <span
              aria-hidden="true"
              className="absolute -top-10 -right-8 size-28 rounded-full bg-sky/20 blur-2xl"
            />
            <Avatar name={user.name} className="size-10 text-sm" />
            <span className="relative min-w-0">
              <span className="block truncate text-sm font-semibold">{user.name}</span>
              <span className="block truncate text-xs font-normal text-white/65">{user.email}</span>
            </span>
          </DropdownMenuLabel>
        </DropdownMenuGroup>
        <DropdownMenuGroup>
          <DropdownMenuLabel className={sectionClass}>Your activity</DropdownMenuLabel>
          <DropdownMenuItem className={itemClass} render={<Link href="/dashboard" />}>
            <LayoutDashboardIcon /> Dashboard
          </DropdownMenuItem>
          <DropdownMenuItem className={itemClass} render={<Link href="/dashboard/listings" />}>
            <LuggageIcon /> My listings
          </DropdownMenuItem>
          <DropdownMenuItem className={itemClass} render={<Link href="/dashboard/parcels" />}>
            <PackageIcon /> My parcel requests
          </DropdownMenuItem>
          <DropdownMenuItem className={itemClass} render={<Link href="/dashboard/messages" />}>
            <MessagesSquareIcon /> Messages
          </DropdownMenuItem>
          <DropdownMenuItem className={itemClass} render={<Link href="/dashboard/saved" />}>
            <StarIcon /> Saved
          </DropdownMenuItem>
        </DropdownMenuGroup>
        <DropdownMenuSeparator className="mx-1 my-1.5" />
        <DropdownMenuGroup>
          <DropdownMenuLabel className={sectionClass}>Account</DropdownMenuLabel>
          <DropdownMenuItem className={itemClass} render={<Link href="/dashboard/profile" />}>
            <UserRoundIcon /> Profile
          </DropdownMenuItem>
          <DropdownMenuItem className={itemClass} render={<Link href="/dashboard/security" />}>
            <ShieldIcon /> Account security
          </DropdownMenuItem>
          {staff && (
            <DropdownMenuItem className={itemClass} render={<Link href="/admin" />}>
              <ShieldCheckIcon /> Admin
            </DropdownMenuItem>
          )}
        </DropdownMenuGroup>
        <DropdownMenuSeparator className="mx-1 my-1.5" />
        <DropdownMenuItem className={itemClass} onClick={signOut}>
          <LogOutIcon /> Sign out
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
