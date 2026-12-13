import { createHash } from "node:crypto";

/**
 * Anonymous visitor fingerprint: a one-way hash of IP + browser, salted with
 * a secret and today's date. It can't be reversed, and changes every day,
 * so it can't be used to follow someone over time. Used only for rate limits
 * and counting unique searches.
 */
export function visitorHash(secret: string, headers: Headers, now = new Date()) {
  const ip = clientIp(headers) ?? "unknown";
  const ua = headers.get("user-agent") ?? "";
  const day = now.toISOString().slice(0, 10);
  return createHash("sha256")
    .update(`${secret}|${day}|${ip}|${ua}`)
    .digest("base64url")
    .slice(0, 32);
}

/**
 * Headers that carry the visitor's address, most trusted first. Vercel sets
 * both itself. `cf-connecting-ip` is deliberately not here: without
 * Cloudflare in front, a visitor can send any value they like in it and look
 * like someone new on every request, which would defeat the rate limits.
 */
export const IP_HEADERS = ["x-vercel-forwarded-for", "x-forwarded-for"];

export function clientIp(headers: Headers) {
  for (const name of IP_HEADERS) {
    const ip = headers.get(name)?.split(",")[0]?.trim();
    if (ip) return ip;
  }
  return undefined;
}
