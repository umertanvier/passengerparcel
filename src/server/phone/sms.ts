import { createHash, randomInt, timingSafeEqual } from "node:crypto";

/**
 * Sends and checks SMS codes. Twilio Verify in production; an in-memory
 * stand-in in development; "disabled" in production without Twilio settings.
 */
export type SmsVerifier = {
  kind: "twilio" | "development" | "disabled";
  /** Sends a code to an E.164 number. */
  start(phone: string): Promise<{ ok: true } | { ok: false; reason: "invalid_number" | "failed" }>;
  check(phone: string, code: string): Promise<"approved" | "wrong" | "expired">;
};

/** Twilio Verify over its REST API (no SDK). Twilio generates, sends and checks the code. */
export function twilioVerifier(opts: {
  accountSid: string;
  authToken: string;
  serviceSid: string;
  fetchImpl?: typeof fetch;
}): SmsVerifier {
  const f = opts.fetchImpl ?? fetch;
  const base = `https://verify.twilio.com/v2/Services/${encodeURIComponent(opts.serviceSid)}`;
  const auth = `Basic ${Buffer.from(`${opts.accountSid}:${opts.authToken}`).toString("base64")}`;
  const post = (path: string, body: Record<string, string>) =>
    f(`${base}/${path}`, {
      method: "POST",
      headers: { Authorization: auth, "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams(body),
    });

  return {
    kind: "twilio",
    async start(phone) {
      const res = await post("Verifications", { To: phone, Channel: "sms" });
      if (res.ok) return { ok: true };
      const data = (await res.json().catch(() => ({}))) as { code?: number };
      // 60200: invalid parameter (bad number). 60205: SMS not supported for landlines.
      if (res.status === 400 && (data.code === 60200 || data.code === 60205)) {
        return { ok: false, reason: "invalid_number" };
      }
      console.error(`[phone] Twilio Verify start failed (${res.status}, code ${data.code})`);
      return { ok: false, reason: "failed" };
    },
    async check(phone, code) {
      const res = await post("VerificationCheck", { To: phone, Code: code });
      // 404: no pending verification (expired, used, or too many attempts).
      if (res.status === 404 || res.status === 429) return "expired";
      if (!res.ok) {
        console.error(`[phone] Twilio Verify check failed (${res.status})`);
        throw new Error("Phone verification is unavailable");
      }
      const data = (await res.json()) as { status?: string };
      return data.status === "approved" ? "approved" : "wrong";
    },
  };
}

/**
 * Production without Twilio settings: phone verification is switched off.
 * Never sends anything and never approves a code. The phone service checks
 * `kind` first and explains to the member that it isn't available.
 */
export function disabledVerifier(): SmsVerifier {
  return {
    kind: "disabled",
    async start() {
      return { ok: false, reason: "failed" };
    },
    async check() {
      return "expired";
    },
  };
}

// ---------------------------------------------------------------------------
// Development stand-in: codes are shown in /dev/mailbox instead of being texted.
// ---------------------------------------------------------------------------

export type DevText = { id: string; to: string; body: string; sentAt: string };

const g = globalThis as unknown as {
  __devTexts?: DevText[];
  __devCodes?: Map<string, { hash: Buffer; expiresAt: number }>;
};

export function devTexts(): DevText[] {
  g.__devTexts ??= [];
  return g.__devTexts;
}

const sha = (s: string) => createHash("sha256").update(s).digest();

export function developmentVerifier(): SmsVerifier {
  g.__devCodes ??= new Map();
  const codes = g.__devCodes;
  return {
    kind: "development",
    async start(phone) {
      const code = String(randomInt(0, 1_000_000)).padStart(6, "0");
      codes.set(phone, { hash: sha(code), expiresAt: Date.now() + 10 * 60_000 });
      const box = devTexts();
      box.unshift({
        id: crypto.randomUUID(),
        to: phone,
        body: `Your PassengerParcel verification code is ${code}. It expires in 10 minutes. Never share it with anyone.`,
        sentAt: new Date().toISOString(),
      });
      box.length = Math.min(box.length, 30);
      console.info(`[dev-sms] code sent to ${phone} (open /dev/mailbox)`);
      return { ok: true };
    },
    async check(phone, code) {
      const entry = codes.get(phone);
      if (!entry || entry.expiresAt < Date.now()) return "expired";
      if (!timingSafeEqual(entry.hash, sha(code))) return "wrong";
      codes.delete(phone);
      return "approved";
    },
  };
}
