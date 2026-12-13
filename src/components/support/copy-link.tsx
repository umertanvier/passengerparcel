"use client";

import { useState } from "react";
import { CheckIcon, CopyIcon } from "lucide-react";

/** Copies a page of this site to the clipboard, or shows it to copy by hand. */
export function CopyLink({ path }: { path: string }) {
  const [state, setState] = useState<"idle" | "copied" | "failed">("idle");

  async function copy() {
    try {
      await navigator.clipboard.writeText(new URL(path, window.location.origin).toString());
      setState("copied");
    } catch {
      setState("failed");
    }
  }

  return (
    <div className="space-y-2">
      <button
        type="button"
        onClick={copy}
        className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-emerald-900 px-4 text-sm font-semibold text-white transition-colors hover:bg-emerald-800"
      >
        {state === "copied" ? (
          <CheckIcon aria-hidden="true" className="size-4" />
        ) : (
          <CopyIcon aria-hidden="true" className="size-4" />
        )}
        <span aria-live="polite">{state === "copied" ? "Link copied" : "Copy private link"}</span>
      </button>
      {state === "failed" && (
        <p className="text-sm">Copying is blocked here. Copy the address from your browser bar.</p>
      )}
    </div>
  );
}
