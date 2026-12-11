"use server";

import { getDb } from "@/db";
import { getCurrentUser } from "@/server/auth";
import {
  createSavedSearch,
  deleteSavedSearch,
  setSavedSearchPaused,
  updateSavedSearch,
} from "@/server/alerts/service";

type Result =
  | { ok: true }
  | {
      ok: false;
      formError?: string;
      fieldErrors?: Record<string, string>;
      needsSignIn?: boolean;
    };

const signedOut = {
  ok: false,
  needsSignIn: true,
  formError: "Sign in to save searches.",
} as const;

/** Save the current search with email alerts. */
export async function saveSearchAction(input: unknown): Promise<Result> {
  const user = await getCurrentUser();
  if (!user) return signedOut;
  if (!user.emailVerified) {
    return {
      ok: false,
      formError: "Please confirm your email address first, so alerts can reach you.",
    };
  }
  const res = await createSavedSearch(getDb(), user.id, input);
  return res.ok ? { ok: true } : res;
}

export async function updateSavedSearchAction(id: string, input: unknown): Promise<Result> {
  const user = await getCurrentUser();
  if (!user) return signedOut;
  return updateSavedSearch(getDb(), user.id, String(id), input);
}

export async function setAlertPausedAction(id: string, paused: boolean): Promise<Result> {
  const user = await getCurrentUser();
  if (!user) return signedOut;
  return setSavedSearchPaused(getDb(), user.id, String(id), Boolean(paused));
}

export async function deleteSavedSearchAction(id: string): Promise<Result> {
  const user = await getCurrentUser();
  if (!user) return signedOut;
  return deleteSavedSearch(getDb(), user.id, String(id));
}
