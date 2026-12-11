"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";

/** Re-checks the page every few seconds while a payment is being confirmed. */
export function AutoRefresh({
  everyMs = 2500,
  maxTries = 12,
}: {
  everyMs?: number;
  maxTries?: number;
}) {
  const router = useRouter();
  const [tries, setTries] = useState(0);
  useEffect(() => {
    if (tries >= maxTries) return;
    const t = setTimeout(() => {
      router.refresh();
      setTries((n) => n + 1);
    }, everyMs);
    return () => clearTimeout(t);
  }, [tries, maxTries, everyMs, router]);
  if (tries >= maxTries) {
    return (
      <p className="text-sm text-muted-foreground">
        This is taking longer than usual. Refresh this page in a minute. You won’t be charged twice.
      </p>
    );
  }
  return null;
}
