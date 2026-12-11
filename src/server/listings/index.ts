import "server-only";
import { hkdfSync } from "node:crypto";
import { DEV_AUTH_SECRET, env } from "@/env";
import { getDb } from "@/db";
import { createCipher, deriveDevKey } from "./crypto";
import type { ListingDeps } from "./service";

/** Key for hashing phone numbers (lookups without decrypting), derived from the encryption key. */
export function phoneHashKey(): Buffer {
  const secret = env.CONTACT_ENCRYPTION_KEY ?? env.BETTER_AUTH_SECRET ?? DEV_AUTH_SECRET;
  return Buffer.from(hkdfSync("sha256", secret, "travelspace", "phone-hash", 32));
}

/** Listing service dependencies for the running app. */
export function getListingDeps(): ListingDeps {
  const key = env.CONTACT_ENCRYPTION_KEY
    ? Buffer.from(env.CONTACT_ENCRYPTION_KEY, "base64")
    : deriveDevKey(env.BETTER_AUTH_SECRET ?? DEV_AUTH_SECRET);
  return { db: getDb(), cipher: createCipher(key), phoneHashKey: phoneHashKey() };
}
