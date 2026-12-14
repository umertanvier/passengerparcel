"use client";

import { useSyncExternalStore } from "react";
import { CONSENT_KEY, decodeConsent, encodeConsent, type ConsentChoice } from "@/lib/analytics";

/** Empty: analytics is off, so there's nothing to ask and nothing is loaded. */
export const MEASUREMENT_ID = process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID?.trim() ?? "";

/** "loading" until the browser has read the saved choice; null: not asked yet. */
export type ConsentState = ConsentChoice | null | "loading";

const listeners = new Set<() => void>();
// Used when the browser blocks storage: the choice then lasts until the page is reloaded.
let unsaved: ConsentChoice | null = null;
let settingsOpen = false;

const notify = () => listeners.forEach((l) => l());

function subscribe(listener: () => void) {
  listeners.add(listener);
  // A choice made in another tab applies here too.
  window.addEventListener("storage", listener);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", listener);
  };
}

export function readConsent(): ConsentChoice | null {
  try {
    return decodeConsent(localStorage.getItem(CONSENT_KEY), Date.now()) ?? unsaved;
  } catch {
    return unsaved;
  }
}

export function saveConsent(choice: ConsentChoice) {
  unsaved = null;
  try {
    localStorage.setItem(CONSENT_KEY, encodeConsent(choice, Date.now()));
  } catch {
    unsaved = choice;
  }
  settingsOpen = false;
  notify();
}

export function setSettingsOpen(open: boolean) {
  settingsOpen = open;
  notify();
}

export function useConsent(): ConsentState {
  return useSyncExternalStore<ConsentState>(subscribe, readConsent, () => "loading");
}

export function useSettingsOpen(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => settingsOpen,
    () => false,
  );
}
