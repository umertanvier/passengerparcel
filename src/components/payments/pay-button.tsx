"use client";

import { useState } from "react";
import { useAction } from "@/lib/use-action";
import { LoaderIcon, LockIcon, SendIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { publishFreeAction, startCheckoutAction } from "@/app/dashboard/listings/[id]/pay/actions";

export function PayButton({
  listingId,
  label,
  free = false,
}: {
  listingId: string;
  label: string;
  /** Free launch period: publishes straight away instead of opening a checkout. */
  free?: boolean;
}) {
  const [error, setError] = useState<string>();
  const [pending, startTransition] = useAction(setError);
  return (
    <div className="space-y-3">
      <Button
        size="lg"
        className="h-12 w-full rounded-xl text-base"
        disabled={pending}
        onClick={() => {
          setError(undefined);
          startTransition(async () => {
            const res = await (free ? publishFreeAction : startCheckoutAction)(listingId);
            if (res.ok) window.location.assign(res.data.url);
            else setError(res.formError ?? "Something went wrong. Please try again.");
          });
        }}
      >
        {pending ? (
          <LoaderIcon className="size-4 animate-spin" aria-hidden="true" />
        ) : free ? (
          <SendIcon className="size-4" aria-hidden="true" />
        ) : (
          <LockIcon className="size-4" aria-hidden="true" />
        )}
        {pending ? (free ? "Publishing…" : "Opening secure checkout…") : label}
      </Button>
      {error && (
        <p role="alert" className="text-sm font-medium text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}
