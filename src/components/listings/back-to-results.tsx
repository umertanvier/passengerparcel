"use client";

import { useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeftIcon } from "lucide-react";

const KEY = "travelspace:lastSearch";

/** Placed on the results page: remembers the current filters for this tab. */
export function RememberSearch({ query }: { query: string }) {
  useEffect(() => {
    try {
      sessionStorage.setItem(KEY, query);
    } catch {
      // storage unavailable (private mode): the link falls back to /explore
    }
  }, [query]);
  return null;
}

/** Returns to the last search in this tab, with its filters (spec §5.3). */
export function BackToResults() {
  const router = useRouter();
  return (
    <Link
      href="/explore"
      onClick={(e) => {
        let query: string | null = null;
        try {
          query = sessionStorage.getItem(KEY);
        } catch {
          // ignore
        }
        if (query) {
          e.preventDefault();
          router.push(`/explore${query}`);
        }
      }}
      className="inline-flex items-center gap-1.5 text-sm font-medium text-sky-ink hover:underline"
    >
      <ArrowLeftIcon className="size-4" aria-hidden="true" /> Back to results
    </Link>
  );
}
