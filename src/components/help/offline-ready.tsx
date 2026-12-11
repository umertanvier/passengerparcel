"use client";

import { useEffect, useState } from "react";
import { WifiOffIcon } from "lucide-react";

type State = "unsupported" | "saving" | "saved";

/**
 * Registers the Travel Help service worker (public/sw.js) and tells the
 * visitor when this page has been saved for offline use.
 */
export function OfflineReady({ label = "this page" }: { label?: string }) {
  const [state, setState] = useState<State>("unsupported");

  useEffect(() => {
    if (!("serviceWorker" in navigator) || !window.isSecureContext) return;
    let cancelled = false;
    const path = window.location.pathname;
    const onMessage = (e: MessageEvent) => {
      if (e.data?.type === "saved-pages" && !cancelled) {
        setState((e.data.paths as string[]).includes(path) ? "saved" : "saving");
      }
    };
    navigator.serviceWorker.addEventListener("message", onMessage);
    (async () => {
      try {
        await navigator.serviceWorker.register(
          process.env.NODE_ENV === "production" ? "/sw.js" : "/sw.js?dev=1",
          { scope: "/" },
        );
        if (!cancelled) setState("saving");
        const reg = await navigator.serviceWorker.ready;
        // Ask the worker to save this page (a no-op if it already has it).
        reg.active?.postMessage({ type: "save-page", path });
      } catch {
        if (!cancelled) setState("unsupported");
      }
    })();
    return () => {
      cancelled = true;
      navigator.serviceWorker.removeEventListener("message", onMessage);
    };
  }, []);

  if (state === "unsupported") return null;
  return (
    <p className="inline-flex items-center gap-1.5 text-xs text-muted-foreground" role="status">
      <WifiOffIcon className="size-3.5" aria-hidden="true" />
      {state === "saved"
        ? `Saved on this device, so ${label} will open even without signal.`
        : "Saving for offline use…"}
    </p>
  );
}
