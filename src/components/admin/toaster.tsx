"use client";

import { useEffect, useState } from "react";
import { XIcon } from "lucide-react";

const EVENT = "admin-toast";

/** Shows a message at the top of the admin area, even if the form that sent it has gone. */
export function showToast(message: string, tone: "ok" | "warn" = "ok") {
  window.dispatchEvent(new CustomEvent(EVENT, { detail: { message, tone } }));
}

export function AdminToaster() {
  const [toast, setToast] = useState<{ message: string; tone: "ok" | "warn"; id: number } | null>(
    null,
  );

  useEffect(() => {
    const onToast = (e: Event) => {
      const { message, tone } = (e as CustomEvent<{ message: string; tone: "ok" | "warn" }>).detail;
      setToast({ message, tone, id: Date.now() });
    };
    window.addEventListener(EVENT, onToast);
    return () => window.removeEventListener(EVENT, onToast);
  }, []);

  useEffect(() => {
    // Warnings stay until dismissed; confirmations fade after a while.
    if (!toast || toast.tone === "warn") return;
    const t = setTimeout(() => setToast(null), 8000);
    return () => clearTimeout(t);
  }, [toast]);

  return (
    // Pinned to the bottom of the screen so it's seen wherever the page is scrolled.
    <div
      role="status"
      aria-live="polite"
      className="pointer-events-none fixed inset-x-0 bottom-4 z-50 flex justify-center px-4 empty:hidden"
    >
      {toast && (
        <div
          key={toast.id}
          className={
            toast.tone === "warn"
              ? "pointer-events-auto flex w-full max-w-lg items-start justify-between gap-3 rounded-2xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950 shadow-lg"
              : "pointer-events-auto flex w-full max-w-lg items-start justify-between gap-3 rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-950 shadow-lg"
          }
        >
          <p>{toast.message}</p>
          <button
            type="button"
            onClick={() => setToast(null)}
            aria-label="Dismiss"
            className="shrink-0 rounded p-0.5 hover:bg-black/5"
          >
            <XIcon className="size-4" aria-hidden="true" />
          </button>
        </div>
      )}
    </div>
  );
}
