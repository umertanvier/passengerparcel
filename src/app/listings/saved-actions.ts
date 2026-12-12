"use server";

import { env } from "@/env";
import { getDb } from "@/db";
import { getCurrentUser } from "@/server/auth";
import { setListingSaved, type SaveResult } from "@/server/listings/saved";

/** Star or unstar a listing for the signed-in member. */
export async function setListingSavedAction(
  listingId: string,
  saved: boolean,
): Promise<SaveResult> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, error: "Sign in to save listings." };
  return setListingSaved(getDb(), user.id, String(listingId), Boolean(saved), {
    includeDemo: env.APP_ENV !== "production",
  });
}
