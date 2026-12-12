"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  LayoutDashboardIcon,
  LogOutIcon,
  LuggageIcon,
  MessagesSquareIcon,
  ShieldCheckIcon,
  ShieldIcon,
  StarIcon,
  UserRoundIcon,
} from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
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

/** Desktop header actions: sign-in buttons, or the account menu when signed in. */
export function UserNav() {
  const router = useRouter();
  const { data, isPending } = authClient.useSession();

  if (isPending) {
    return <div className="h-9 w-44" aria-hidden="true" />;
  }

  if (!data) {
    return (
      <div className="flex items-center gap-2">
        <Link
          href="/sign-in"
          className={cn(buttonVariants({ variant: "ghost", size: "lg" }), "px-3")}
        >
          Sign in
        </Link>
        <Link href="/register" className={cn(buttonVariants({ size: "lg" }), "px-4")}>
          Post a listing
        </Link>
      </div>
    );
  }

  const { user } = data;

  async function signOut() {
    await authClient.signOut();
    router.push("/");
    router.refresh();
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger className="flex items-center gap-2 rounded-full border bg-white py-1 pr-3 pl-1 text-sm font-medium text-navy transition-colors hover:bg-muted">
        <span
          aria-hidden="true"
          className="flex size-7 items-center justify-center rounded-full bg-navy text-xs font-bold text-white"
        >
          {initials(user.name)}
        </span>
        <span className="max-w-32 truncate">{user.name}</span>
        <span className="sr-only">, account menu</span>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-56">
        <DropdownMenuGroup>
          <DropdownMenuLabel className="truncate">{user.email}</DropdownMenuLabel>
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        <DropdownMenuItem render={<Link href="/dashboard" />}>
          <LayoutDashboardIcon /> Dashboard
        </DropdownMenuItem>
        <DropdownMenuItem render={<Link href="/dashboard/listings" />}>
          <LuggageIcon /> My listings
        </DropdownMenuItem>
        <DropdownMenuItem render={<Link href="/dashboard/messages" />}>
          <MessagesSquareIcon /> Messages
        </DropdownMenuItem>
        <DropdownMenuItem render={<Link href="/dashboard/saved" />}>
          <StarIcon /> Saved listings
        </DropdownMenuItem>
        <DropdownMenuItem render={<Link href="/dashboard/profile" />}>
          <UserRoundIcon /> Profile
        </DropdownMenuItem>
        <DropdownMenuItem render={<Link href="/dashboard/security" />}>
          <ShieldIcon /> Account security
        </DropdownMenuItem>
        {(user.role === "admin" || user.role === "moderator") && (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuItem render={<Link href="/admin" />}>
              <ShieldCheckIcon /> Admin
            </DropdownMenuItem>
          </>
        )}
        <DropdownMenuSeparator />
        <DropdownMenuItem onClick={signOut}>
          <LogOutIcon /> Sign out
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
