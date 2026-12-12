import { z } from "zod";

/** Development-only fallback so `npm run dev` works with no setup. Never used in production. */
export const DEV_AUTH_SECRET = "dev-only-insecure-secret-change-me-0123456789abcdef";

const optionalString = z
  .string()
  .trim()
  .optional()
  .transform((v) => v || undefined);

/**
 * Environment configuration, validated once.
 *
 * APP_ENV is separate from NODE_ENV on purpose: `next build` always sets
 * NODE_ENV=production, but only a real production deployment should set
 * APP_ENV=production. That stops demo data from ever running in production
 * (spec §18.7) and requires real secrets and services there.
 */
const schema = z
  .object({
    APP_ENV: z.enum(["development", "demo", "production"]).default("development"),
    NEXT_PUBLIC_SITE_URL: z.url().default("http://localhost:3000"),
    /** Postgres connection string. If empty in development, local PGlite is used. */
    DATABASE_URL: optionalString,
    /**
     * Direct (non-pooled) Neon connection, used only for migrations. Written
     * by `neon env pull` / `neon checkout`. Falls back to DATABASE_URL.
     */
    DATABASE_URL_UNPOOLED: optionalString,
    /** Folder for the local PGlite database (development only). */
    PGLITE_DATA_DIR: z.string().default("./.data/pglite"),

    /** Signs session cookies and tokens. At least 32 random characters. */
    BETTER_AUTH_SECRET: optionalString,

    /**
     * 32-byte key (base64) for encrypting contact details at rest.
     * Required in production. Losing it makes stored contact details unreadable.
     */
    CONTACT_ENCRYPTION_KEY: optionalString,

    /** Resend API key. If empty outside production, emails go to the dev mailbox. */
    RESEND_API_KEY: optionalString,
    /** Sender, e.g. "PassengerParcel <no-reply@yourdomain.com>" (domain verified in Resend). */
    EMAIL_FROM: z.string().default("PassengerParcel <onboarding@resend.dev>"),

    /** Optional Sentry error reporting (server errors only). Empty: errors are only logged. */
    SENTRY_DSN: z
      .url()
      .startsWith("https://")
      .optional()
      .or(z.literal("").transform(() => undefined)),

    /**
     * One-click sign-in. Each provider is switched on only when both its ID
     * and secret are set (see docs/SOCIAL-SIGN-IN.md).
     */
    GOOGLE_CLIENT_ID: optionalString,
    GOOGLE_CLIENT_SECRET: optionalString,
    FACEBOOK_CLIENT_ID: optionalString,
    FACEBOOK_CLIENT_SECRET: optionalString,

    /** Cloudflare Turnstile bot protection. Optional in development. */
    NEXT_PUBLIC_TURNSTILE_SITE_KEY: optionalString,
    TURNSTILE_SECRET_KEY: optionalString,

    /**
     * PayPal: listing fees are paid through PayPal Checkout and go to the
     * PayPal Business account these keys belong to (see docs/PAYPAL.md).
     * If empty outside production, a labelled local test checkout is used
     * instead. If empty in production, listings can't be paid for.
     */
    PAYPAL_CLIENT_ID: optionalString,
    PAYPAL_CLIENT_SECRET: optionalString,
    /** "sandbox" (test money) or "live" (real money, production only). */
    PAYPAL_ENVIRONMENT: z.enum(["sandbox", "live"]).default("sandbox"),
    /** ID of the webhook created in the PayPal app for /api/payments/paypal/webhook. */
    PAYPAL_WEBHOOK_ID: optionalString,
    /**
     * Free launch period: until this date listings are published without a
     * fee. "2026-12-21" means until the end of that day (UTC). Empty: fees apply.
     */
    FREE_LISTINGS_UNTIL: optionalString.refine(
      (v) => !v || (/^\d{4}-\d{2}-\d{2}/.test(v) && !Number.isNaN(Date.parse(v))),
      "FREE_LISTINGS_UNTIL must be a date like 2026-12-21",
    ),

    /**
     * Twilio Verify, for phone number verification by SMS code. All three or
     * none. If empty outside production, codes appear in the /dev/mailbox
     * instead. If empty in production, phone verification is switched off:
     * nobody can add a new WhatsApp or phone number to a listing (numbers
     * verified earlier keep working). Email and in-app messages still work.
     */
    TWILIO_ACCOUNT_SID: optionalString,
    TWILIO_AUTH_TOKEN: optionalString,
    TWILIO_VERIFY_SERVICE_SID: optionalString,

    /** Protects /api/cron/* (Vercel Cron sends it as a Bearer token). */
    CRON_SECRET: optionalString,
  })
  .superRefine((env, ctx) => {
    if (Boolean(env.PAYPAL_CLIENT_ID) !== Boolean(env.PAYPAL_CLIENT_SECRET)) {
      ctx.addIssue({
        code: "custom",
        path: ["PAYPAL_CLIENT_SECRET"],
        message: "Set both PAYPAL_CLIENT_ID and PAYPAL_CLIENT_SECRET, or neither",
      });
    }
    if (env.APP_ENV !== "production" && env.PAYPAL_ENVIRONMENT === "live") {
      ctx.addIssue({
        code: "custom",
        path: ["PAYPAL_ENVIRONMENT"],
        message: "PAYPAL_ENVIRONMENT=live (real money) is only allowed when APP_ENV=production",
      });
    }
    for (const [id, secret, label] of [
      ["GOOGLE_CLIENT_ID", "GOOGLE_CLIENT_SECRET", "Google"],
      ["FACEBOOK_CLIENT_ID", "FACEBOOK_CLIENT_SECRET", "Facebook"],
    ] as const) {
      if (Boolean(env[id]) !== Boolean(env[secret])) {
        ctx.addIssue({
          code: "custom",
          path: [secret],
          message: `Set both ${id} and ${secret} to turn on ${label} sign-in, or neither`,
        });
      }
    }
    const twilio = [env.TWILIO_ACCOUNT_SID, env.TWILIO_AUTH_TOKEN, env.TWILIO_VERIFY_SERVICE_SID];
    if (twilio.some(Boolean) && !twilio.every(Boolean)) {
      ctx.addIssue({
        code: "custom",
        path: ["TWILIO_VERIFY_SERVICE_SID"],
        message:
          "Set TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN and TWILIO_VERIFY_SERVICE_SID together, or none",
      });
    }
    if (env.APP_ENV !== "production") return;
    if (env.PAYPAL_CLIENT_ID) {
      if (env.PAYPAL_ENVIRONMENT !== "live") {
        ctx.addIssue({
          code: "custom",
          path: ["PAYPAL_ENVIRONMENT"],
          message: "Use PAYPAL_ENVIRONMENT=live with live PayPal keys when APP_ENV=production",
        });
      }
      if (!env.PAYPAL_WEBHOOK_ID) {
        ctx.addIssue({
          code: "custom",
          path: ["PAYPAL_WEBHOOK_ID"],
          message:
            "PAYPAL_WEBHOOK_ID is required with PayPal in production (it completes payments when someone closes the tab after approving)",
        });
      }
    }
    const require = (key: keyof typeof env, message: string) => {
      if (!env[key]) ctx.addIssue({ code: "custom", path: [key], message });
    };
    require("DATABASE_URL", "DATABASE_URL is required when APP_ENV=production");
    require("BETTER_AUTH_SECRET", "BETTER_AUTH_SECRET is required when APP_ENV=production");
    require("CONTACT_ENCRYPTION_KEY", "CONTACT_ENCRYPTION_KEY is required when APP_ENV=production");
    require("RESEND_API_KEY", "RESEND_API_KEY is required when APP_ENV=production");
    require("TURNSTILE_SECRET_KEY", "TURNSTILE_SECRET_KEY is required when APP_ENV=production");
    require("NEXT_PUBLIC_TURNSTILE_SITE_KEY", "NEXT_PUBLIC_TURNSTILE_SITE_KEY is required when APP_ENV=production");
    require("CRON_SECRET", "CRON_SECRET is required when APP_ENV=production");
    if (
      env.CONTACT_ENCRYPTION_KEY &&
      Buffer.from(env.CONTACT_ENCRYPTION_KEY, "base64").length !== 32
    ) {
      ctx.addIssue({
        code: "custom",
        path: ["CONTACT_ENCRYPTION_KEY"],
        message: "CONTACT_ENCRYPTION_KEY must be 32 bytes, base64-encoded",
      });
    }
    if (env.BETTER_AUTH_SECRET && env.BETTER_AUTH_SECRET.length < 32) {
      ctx.addIssue({
        code: "custom",
        path: ["BETTER_AUTH_SECRET"],
        message: "BETTER_AUTH_SECRET must be at least 32 characters",
      });
    }
  });

export type Env = z.infer<typeof schema>;

export function parseEnv(source: Record<string, string | undefined>): Env {
  const result = schema.safeParse(source);
  if (!result.success) {
    const details = result.error.issues
      .map((i) => `  - ${i.path.join(".") || "(root)"}: ${i.message}`)
      .join("\n");
    throw new Error(`Invalid environment configuration:\n${details}`);
  }
  return result.data;
}

export const env = parseEnv(process.env);
