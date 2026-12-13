import { AlertTriangleIcon, CheckCircle2Icon } from "lucide-react";
import { isStale } from "@/lib/help";
import { cn } from "@/lib/utils";

export function reviewDate(d: Date) {
  return d.toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
}

/** "Last verified 3 Dec 2026", with a warning once it's older than the review interval. */
export function ReviewStamp({
  lastReviewedAt,
  now,
  className,
}: {
  lastReviewedAt: Date | null;
  now: Date;
  className?: string;
}) {
  if (!lastReviewedAt) return null;
  const stale = isStale(lastReviewedAt, now);
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 text-xs",
        stale ? "text-amber-800" : "text-muted-foreground",
        className,
      )}
    >
      {stale ? (
        <AlertTriangleIcon className="size-3.5" aria-hidden="true" />
      ) : (
        <CheckCircle2Icon className="size-3.5 text-emerald-600" aria-hidden="true" />
      )}
      Last verified {reviewDate(lastReviewedAt)}
      {stale && ". Not checked recently: confirm with the official source"}
    </span>
  );
}
