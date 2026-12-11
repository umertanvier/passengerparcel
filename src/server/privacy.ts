import { createHash } from "node:crypto";

/**
 * Anonymous visitor fingerprint: a one-way hash of IP + browser, salted with
 * a secret and today's date. It can't be reversed, and changes every day,
 * so it can't be used to follow someone over time. Used only for rate limits
 * and counting unique searches.
 */
export function visitorHash(secret: string, headers: Headers, now = new Date()) {
  const ip =
    headers.get("cf-connecting-ip") ??
    headers.get("x-real-ip") ??
    headers.get("x-forwarded-for")?.split(",")[0]?.trim() ??
    "unknown";
  const ua = headers.get("user-agent") ?? "";
  const day = now.toISOString().slice(0, 10);
  return createHash("sha256")
    .update(`${secret}|${day}|${ip}|${ua}`)
    .digest("base64url")
    .slice(0, 32);
}

export function clientIp(headers: Headers) {
  return (
    headers.get("cf-connecting-ip") ??
    headers.get("x-real-ip") ??
    headers.get("x-forwarded-for")?.split(",")[0]?.trim() ??
    undefined
  );
}
