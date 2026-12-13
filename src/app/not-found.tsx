import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export default function NotFound() {
  return (
    <div className="mx-auto flex max-w-xl flex-1 flex-col items-center justify-center px-4 py-24 text-center">
      <p className="text-sm font-semibold text-sky-ink">404</p>
      <h1 className="mt-2 text-3xl font-bold text-navy">We can&apos;t find that page</h1>
      <p className="mt-4 text-muted-foreground">
        The link may be out of date, or the listing may have ended or been taken down.
      </p>
      <div className="mt-8 flex flex-wrap justify-center gap-3">
        <Link href="/explore" className={cn(buttonVariants({ size: "lg" }), "h-11 px-5")}>
          Explore listings
        </Link>
        <Link
          href="/"
          className={cn(buttonVariants({ size: "lg", variant: "outline" }), "h-11 px-5")}
        >
          Back to home
        </Link>
      </div>
    </div>
  );
}
