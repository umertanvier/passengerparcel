"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { LoaderIcon } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import { setParcelRequestStatusAction } from "@/app/dashboard/parcels/actions";
import { EDITABLE_STATUSES, ENDED_STATUSES, type ListingStatus } from "@/lib/listing-rules";
import { useAction } from "@/lib/use-action";
import { cn } from "@/lib/utils";

/** View, edit, pause, resume or remove one of your parcel requests. */
export function ParcelRequestActions({
  id,
  slug,
  status,
}: {
  id: string;
  slug: string;
  status: ListingStatus;
}) {
  const router = useRouter();
  const [error, setError] = useState<string>();
  const [pending, start] = useAction(setError);
  const [confirmingRemove, setConfirmingRemove] = useState(false);
  const small = cn(buttonVariants({ variant: "outline", size: "sm" }), "rounded-lg");

  function run(to: "paused" | "published" | "removed_by_publisher") {
    setError(undefined);
    start(async () => {
      const res = await setParcelRequestStatusAction(id, to);
      if (!res.ok) setError(res.formError ?? "Something went wrong.");
      setConfirmingRemove(false);
      router.replace("/dashboard/parcels");
      router.refresh();
    });
  }

  const ended = ENDED_STATUSES.includes(status);

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        {status !== "removed_by_publisher" && status !== "removed_by_admin" && (
          <Link href={`/parcels/${slug}`} className={small}>
            {status === "published" ? "View" : "Preview"}
          </Link>
        )}
        {EDITABLE_STATUSES.includes(status) && (
          <Link href={`/dashboard/parcels/${id}/edit`} className={small}>
            Edit
          </Link>
        )}
        {status === "published" && (
          <Button
            variant="outline"
            size="sm"
            className="rounded-lg"
            disabled={pending}
            onClick={() => run("paused")}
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
            onClick={() => run("published")}
          >
            Resume
          </Button>
        )}
        {!ended &&
          status !== "removed_by_admin" &&
          (confirmingRemove ? (
            <span className="flex flex-wrap items-center gap-2 text-sm">
              <span>Remove this request? This can’t be undone.</span>
              <Button
                variant="destructive"
                size="sm"
                className="rounded-lg"
                disabled={pending}
                onClick={() => run("removed_by_publisher")}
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
