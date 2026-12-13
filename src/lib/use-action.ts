"use client";

import { useRef, useTransition } from "react";
import { unstable_rethrow } from "next/navigation";

export const OFFLINE_MESSAGE =
  "You seem to be offline. Nothing was sent. Check your connection and try again.";
export const FAILED_MESSAGE =
  "That didn’t go through. Check your connection and try again. If it keeps happening, refresh the page.";

/** What to tell someone when a request never got a proper answer. */
export const requestFailedMessage = () =>
  typeof navigator !== "undefined" && navigator.onLine === false ? OFFLINE_MESSAGE : FAILED_MESSAGE;

/**
 * useTransition for server actions, with two things every form needs:
 *
 * - A dropped connection (or a tab left open across a new release) makes the
 *   action throw. Uncaught, that replaces the whole page and loses what was
 *   typed. Here it becomes a message for `onFail`, and the form stays put.
 * - A second click while the first is still running is ignored, so nothing is
 *   sent twice. `pending` alone can't do that: it only changes on re-render.
 */
export function useAction(onFail: (message: string) => void) {
  const [pending, startTransition] = useTransition();
  const running = useRef(false);

  const start = (work: () => Promise<unknown>) => {
    if (running.current) return;
    running.current = true;
    startTransition(async () => {
      try {
        await work();
      } catch (error) {
        unstable_rethrow(error); // redirects and not-found are Next.js's to handle
        onFail(requestFailedMessage());
      } finally {
        running.current = false;
      }
    });
  };

  return [pending, start] as const;
}
