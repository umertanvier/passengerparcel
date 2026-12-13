import "server-only";
import { DEV_AUTH_SECRET, env } from "@/env";
import { getDb } from "@/db";
import { createCipher, deriveDevKey } from "./crypto";
import type { ListingDeps } from "./service";

/** Listing service dependencies for the running app. */
export function getListingDeps(): ListingDeps {
  const key = env.CONTACT_ENCRYPTION_KEY
    ? Buffer.from(env.CONTACT_ENCRYPTION_KEY, "base64")
    : deriveDevKey(env.BETTER_AUTH_SECRET ?? DEV_AUTH_SECRET);
  return { db: getDb(), cipher: createCipher(key) };
}
