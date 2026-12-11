"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { MenuIcon } from "lucide-react";
import { mainNav } from "@/config/brand.config";
import { Button, buttonVariants } from "@/components/ui/button";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { authClient } from "@/lib/auth-client";
import { cn } from "@/lib/utils";

export function MobileNav() {
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);
  const router = useRouter();
  const { data: session } = authClient.useSession();

  async function signOut() {
    close();
    await authClient.signOut();
    router.push("/");
    router.refresh();
  }

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger
        render={
          <Button variant="ghost" size="icon-lg" className="md:hidden" aria-label="Open menu" />
        }
      >
        <MenuIcon className="size-5" />
      </SheetTrigger>
      <SheetContent side="right" className="w-[85vw] max-w-sm">
        <SheetHeader>
          <SheetTitle>Menu</SheetTitle>
        </SheetHeader>
        <nav aria-label="Mobile" className="flex flex-col gap-1 px-4">
          {[{ label: "Home", href: "/" }, ...mainNav].map((item) => (
            <Link
              key={item.href}
              href={item.href}
              onClick={close}
              className="rounded-md px-3 py-3 text-base font-medium text-navy hover:bg-muted"
            >
              {item.label}
            </Link>
          ))}
        </nav>
        <div className="mt-auto flex flex-col gap-2 p-4">
          {session ? (
            <>
              <p className="truncate px-1 pb-1 text-sm text-muted-foreground">
                Signed in as <span className="font-medium text-navy">{session.user.name}</span>
              </p>
              <Link
                href="/dashboard"
                onClick={close}
                className={cn(buttonVariants({ size: "lg" }), "h-11")}
              >
                Dashboard
              </Link>
              {(session.user.role === "admin" || session.user.role === "moderator") && (
                <Link
                  href="/admin"
                  onClick={close}
                  className={cn(buttonVariants({ variant: "outline", size: "lg" }), "h-11")}
                >
                  Admin
                </Link>
              )}
              <Link
                href="/dashboard/listings/new"
                onClick={close}
                className={cn(buttonVariants({ variant: "outline", size: "lg" }), "h-11")}
              >
                Post a listing
              </Link>
              <Button variant="outline" size="lg" className="h-11" onClick={signOut}>
                Sign out
              </Button>
            </>
          ) : (
            <>
              <Link
                href="/sign-in"
                onClick={close}
                className={cn(buttonVariants({ variant: "outline", size: "lg" }), "h-11")}
              >
                Sign in
              </Link>
              <Link
                href="/register"
                onClick={close}
                className={cn(buttonVariants({ size: "lg" }), "h-11")}
              >
                Post a listing
              </Link>
            </>
          )}
        </div>
      </SheetContent>
    </Sheet>
  );
}
