import { describe, expect, it } from "vitest";
import { parseEnv } from "@/env";

describe("parseEnv", () => {
  it("applies development defaults", () => {
    const env = parseEnv({});
    expect(env.APP_ENV).toBe("development");
    expect(env.DATABASE_URL).toBeUndefined();
    expect(env.NEXT_PUBLIC_SITE_URL).toBe("http://localhost:3000");
  });

  it("treats an empty DATABASE_URL as unset", () => {
    expect(parseEnv({ DATABASE_URL: "  " }).DATABASE_URL).toBeUndefined();
  });

  it("requires DATABASE_URL in production", () => {
    expect(() => parseEnv({ APP_ENV: "production" })).toThrow(/DATABASE_URL is required/);
  });

  it("requires auth, email and bot-protection secrets in production", () => {
    const run = () => parseEnv({ APP_ENV: "production", DATABASE_URL: "postgres://x" });
    expect(run).toThrow(/BETTER_AUTH_SECRET is required/);
    expect(run).toThrow(/RESEND_API_KEY is required/);
    expect(run).toThrow(/TURNSTILE_SECRET_KEY is required/);
  });

  it("accepts a complete production configuration", () => {
    const env = parseEnv({
      APP_ENV: "production",
      DATABASE_URL: "postgres://x",
      BETTER_AUTH_SECRET: "a".repeat(32),
      RESEND_API_KEY: "re_test",
      TURNSTILE_SECRET_KEY: "secret",
      NEXT_PUBLIC_TURNSTILE_SITE_KEY: "site",
      CONTACT_ENCRYPTION_KEY: Buffer.alloc(32, 1).toString("base64"),
      CRON_SECRET: "cron",
      TWILIO_ACCOUNT_SID: "AC_test",
      TWILIO_AUTH_TOKEN: "token",
      TWILIO_VERIFY_SERVICE_SID: "VA_test",
    });
    expect(env.APP_ENV).toBe("production");
  });

  it("requires a cron secret in production", () => {
    expect(() =>
      parseEnv({
        APP_ENV: "production",
        DATABASE_URL: "postgres://x",
        BETTER_AUTH_SECRET: "a".repeat(32),
        RESEND_API_KEY: "re_test",
        TURNSTILE_SECRET_KEY: "secret",
        NEXT_PUBLIC_TURNSTILE_SITE_KEY: "site",
        CONTACT_ENCRYPTION_KEY: Buffer.alloc(32, 1).toString("base64"),
      }),
    ).toThrow(/CRON_SECRET/);
  });

  it("needs all three Twilio Verify settings or none", () => {
    expect(() => parseEnv({ TWILIO_ACCOUNT_SID: "AC_test" })).toThrow(/TWILIO_VERIFY_SERVICE_SID/);
    expect(() => parseEnv({ TWILIO_ACCOUNT_SID: "AC_test", TWILIO_AUTH_TOKEN: "token" })).toThrow(
      /TWILIO_VERIFY_SERVICE_SID/,
    );
  });

  it("starts in production without Twilio (phone verification is then off)", () => {
    const env = parseEnv({
      APP_ENV: "production",
      DATABASE_URL: "postgres://x",
      BETTER_AUTH_SECRET: "a".repeat(32),
      RESEND_API_KEY: "re_test",
      TURNSTILE_SECRET_KEY: "secret",
      NEXT_PUBLIC_TURNSTILE_SITE_KEY: "site",
      CONTACT_ENCRYPTION_KEY: Buffer.alloc(32, 1).toString("base64"),
      CRON_SECRET: "cron",
    });
    expect(env.TWILIO_VERIFY_SERVICE_SID).toBeUndefined();
    // Half-configured Twilio is still refused in production.
    expect(() =>
      parseEnv({
        APP_ENV: "production",
        DATABASE_URL: "postgres://x",
        TWILIO_ACCOUNT_SID: "AC_test",
      }),
    ).toThrow(/TWILIO_VERIFY_SERVICE_SID/);
  });

  it("needs both PayPal keys or neither", () => {
    expect(() => parseEnv({ PAYPAL_CLIENT_ID: "id" })).toThrow(/PAYPAL_CLIENT_SECRET/);
    const env = parseEnv({ PAYPAL_CLIENT_ID: "id", PAYPAL_CLIENT_SECRET: "secret" });
    expect(env.PAYPAL_CLIENT_ID).toBe("id");
    expect(env.PAYPAL_ENVIRONMENT).toBe("sandbox");
  });

  it("refuses live PayPal (real money) outside production", () => {
    expect(() =>
      parseEnv({ PAYPAL_CLIENT_ID: "id", PAYPAL_CLIENT_SECRET: "s", PAYPAL_ENVIRONMENT: "live" }),
    ).toThrow(/only allowed when APP_ENV=production/);
  });

  it("in production, PayPal must be live and have its webhook", () => {
    const base = {
      APP_ENV: "production",
      DATABASE_URL: "postgres://x",
      BETTER_AUTH_SECRET: "a".repeat(32),
      RESEND_API_KEY: "re_test",
      TURNSTILE_SECRET_KEY: "secret",
      NEXT_PUBLIC_TURNSTILE_SITE_KEY: "site",
      CONTACT_ENCRYPTION_KEY: Buffer.alloc(32, 1).toString("base64"),
      CRON_SECRET: "cron",
      TWILIO_ACCOUNT_SID: "AC_test",
      TWILIO_AUTH_TOKEN: "token",
      TWILIO_VERIFY_SERVICE_SID: "VA_test",
      PAYPAL_CLIENT_ID: "id",
      PAYPAL_CLIENT_SECRET: "s",
    };
    expect(() => parseEnv(base)).toThrow(/PAYPAL_ENVIRONMENT=live/);
    expect(() => parseEnv({ ...base, PAYPAL_ENVIRONMENT: "live" })).toThrow(/PAYPAL_WEBHOOK_ID/);
    expect(
      parseEnv({ ...base, PAYPAL_ENVIRONMENT: "live", PAYPAL_WEBHOOK_ID: "WH-1" })
        .PAYPAL_WEBHOOK_ID,
    ).toBe("WH-1");
  });

  it("rejects a short auth secret in production", () => {
    expect(() =>
      parseEnv({
        APP_ENV: "production",
        DATABASE_URL: "postgres://x",
        BETTER_AUTH_SECRET: "too-short",
        RESEND_API_KEY: "re_test",
        TURNSTILE_SECRET_KEY: "secret",
        NEXT_PUBLIC_TURNSTILE_SITE_KEY: "site",
      }),
    ).toThrow(/at least 32 characters/);
  });

  it("rejects an unknown APP_ENV", () => {
    expect(() => parseEnv({ APP_ENV: "staging" })).toThrow(/APP_ENV/);
  });
});
