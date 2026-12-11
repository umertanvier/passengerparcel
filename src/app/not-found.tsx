import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export default function NotFound() {
  return (
    <div className="mx-auto flex max-w-xl flex-1 flex-col items-center justify-center px-4 py-24 text-center">
      <p className="text-sm font-semibold text-sky-ink">404</p>
      <h1 className="mt-2 text-3xl font-bold text-navy">This page isn&apos;t here yet</h1>
      <p className="mt-4 text-muted-foreground">
        It may not have been built yet, or the link may be out of date.
      </p>
      <Link href="/" className={cn(buttonVariants({ size: "lg" }), "mt-8 h-11 px-5")}>
        Back to home
      </Link>
    </div>
  );
}
