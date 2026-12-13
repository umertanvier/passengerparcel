"use client";

import { useEffect } from "react";
import Link from "next/link";
import { Button, buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/** Shown inside the normal header and footer when a page fails to load. */
export default function ErrorPage({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <div className="mx-auto flex max-w-xl flex-1 flex-col items-center justify-center px-4 py-24 text-center">
      <h1 className="text-3xl font-bold text-navy">This page didn&apos;t load</h1>
      <p className="mt-4 text-muted-foreground">
        It may be your connection, or a problem on our side. Please try again.
      </p>
      <div className="mt-8 flex flex-wrap justify-center gap-3">
        <Button size="lg" className="h-11 px-5" onClick={() => retry()}>
          Try again
        </Button>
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
