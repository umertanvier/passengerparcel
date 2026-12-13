"use client";

import { useState } from "react";
import { useAction } from "@/lib/use-action";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { LoaderIcon } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import { setListingStatusAction } from "@/app/dashboard/listings/actions";
import { EDITABLE_STATUSES, ENDED_STATUSES, type ListingStatus } from "@/lib/listing-rules";
import { cn } from "@/lib/utils";

export function ListingActions({
  id,
  slug,
  status,
  free = false,
}: {
  id: string;
  slug: string;
  status: ListingStatus;
  /** Free launch period: "Publish" instead of "Pay & publish". */
  free?: boolean;
}) {
  const router = useRouter();
  const [error, setError] = useState<string>();
  const [pending, startTransition] = useAction(setError);
  const [confirmingRemove, setConfirmingRemove] = useState(false);

  function run(action: () => Promise<{ ok: boolean; formError?: string }>) {
    setError(undefined);
    startTransition(async () => {
      const res = await action();
      if (!res.ok) setError(res.formError ?? "Something went wrong.");
      setConfirmingRemove(false);
      // Drop one-off banners such as ?created=1 and show the new status.
      router.replace("/dashboard/listings");
      router.refresh();
    });
  }

  const ended = ENDED_STATUSES.includes(status);

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        {(status === "pending_payment" || status === "payment_failed") && (
          <Link
            href={`/dashboard/listings/${id}/pay`}
            className={cn(buttonVariants({ size: "sm" }), "rounded-lg")}
          >
            {free
              ? "Publish free"
              : status === "payment_failed"
                ? "Retry payment"
                : "Pay & publish"}
          </Link>
        )}
        {(status === "expired" || status === "removed_by_publisher") && (
          <Link
            href={`/dashboard/listings/new?copy=${id}`}
            className={cn(buttonVariants({ variant: "outline", size: "sm" }), "rounded-lg")}
          >
            Post again
          </Link>
        )}
        {status !== "removed_by_publisher" && status !== "removed_by_admin" && (
          <Link
            href={`/listings/${slug}`}
            className={cn(buttonVariants({ variant: "outline", size: "sm" }), "rounded-lg")}
          >
            {status === "published" ? "View" : "Preview"}
          </Link>
        )}
        {EDITABLE_STATUSES.includes(status) && (
          <Link
            href={`/dashboard/listings/${id}/edit`}
            className={cn(buttonVariants({ variant: "outline", size: "sm" }), "rounded-lg")}
          >
            Edit
          </Link>
        )}
        {status === "published" && (
          <Button
            variant="outline"
            size="sm"
            className="rounded-lg"
            disabled={pending}
            onClick={() => run(() => setListingStatusAction(id, "paused"))}
          >
            Pause
          </Button>
        )}
        {status === "paused" && (
          <Button
            variant="outline"
            size="sm"
            className="rounded-lg"
            disabled={pending}
            onClick={() => run(() => setListingStatusAction(id, "published"))}
          >
            Resume
          </Button>
        )}
        {!ended &&
          status !== "removed_by_admin" &&
          (confirmingRemove ? (
            <span className="flex items-center gap-2 text-sm">
              <span>Remove this listing? This can’t be undone.</span>
              <Button
                variant="destructive"
                size="sm"
                className="rounded-lg"
                disabled={pending}
                onClick={() => run(() => setListingStatusAction(id, "removed_by_publisher"))}
              >
                Yes, remove
              </Button>
              <Button
                variant="ghost"
                size="sm"
                className="rounded-lg"
                onClick={() => setConfirmingRemove(false)}
              >
                Keep
              </Button>
            </span>
          ) : (
            <Button
              variant="ghost"
              size="sm"
              className="rounded-lg text-destructive hover:text-destructive"
              disabled={pending}
              onClick={() => setConfirmingRemove(true)}
            >
              Remove
            </Button>
          ))}
        {pending && (
          <LoaderIcon className="size-4 animate-spin text-muted-foreground" aria-label="Working" />
        )}
      </div>
      {error && (
        <p role="alert" className="text-sm font-medium text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}
