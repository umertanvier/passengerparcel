import { createHmac, timingSafeEqual } from "node:crypto";

/**
 * Signed unsubscribe tokens for alert emails, so a link works without signing
 * in but can't be forged or pointed at someone else's alerts.
 *
 *   "s:<savedSearchId>" stops one saved search's emails
 *   "u:<userId>"        stops all of a user's alert emails
 *
 * Tokens don't expire: an unsubscribe link in an old email must keep working.
 */
export type UnsubscribeTarget = { kind: "search"; id: string } | { kind: "user"; id: string };

function mac(secret: string, payload: string) {
  return createHmac("sha256", `alerts-unsubscribe:${secret}`)
    .update(payload)
    .digest()
    .subarray(0, 18);
}

export function signUnsubscribe(secret: string, target: UnsubscribeTarget): string {
  const payload = `${target.kind === "search" ? "s" : "u"}:${target.id}`;
  return `${Buffer.from(payload).toString("base64url")}.${mac(secret, payload).toString("base64url")}`;
}

export function verifyUnsubscribe(secret: string, token: string): UnsubscribeTarget | null {
  const [encoded, sig] = token.split(".");
  if (!encoded || !sig) return null;
  const payload = Buffer.from(encoded, "base64url").toString();
  const given = Buffer.from(sig, "base64url");
  const expected = mac(secret, payload);
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) return null;
  const match = /^([su]):(.{1,100})$/.exec(payload);
  if (!match) return null;
  return { kind: match[1] === "s" ? "search" : "user", id: match[2] };
}
