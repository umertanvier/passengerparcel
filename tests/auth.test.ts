import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createDb, type DbConnection } from "@/db/create-db";
import { createAuth, type Auth } from "@/server/auth/create-auth";
import { roles } from "@/server/auth/permissions";
import type { EmailMessage } from "@/server/email/templates";
import { registerSchema, safeRedirectPath } from "@/lib/validation/auth";

const BASE = "http://localhost:3000";
let conn: DbConnection;
let auth: Auth;
const sent: EmailMessage[] = [];

/** Pulls the one-time link out of the most recent email to `to`. */
function lastLinkTo(to: string): URL {
  const mail = sent.find((m) => m.to === to);
  const match = mail?.text.match(/https?:\/\/\S+/);
  if (!match) throw new Error(`No link emailed to ${to}`);
  return new URL(match[0]);
}

async function registerAndVerify(email: string, password = "correct horse battery") {
  await auth.api.signUpEmail({ body: { name: "Test User", email, password } });
  const link = lastLinkTo(email);
  await auth.api.verifyEmail({ query: { token: link.searchParams.get("token")! } });
}

beforeAll(async () => {
  conn = createDb({ pgliteDataDir: "memory://" });
  await conn.migrate();
  auth = createAuth({
    db: conn.db,
    baseURL: BASE,
    secret: "test-secret-test-secret-test-secret-00",
    sendEmail: async (m) => {
      sent.unshift(m);
    },
    production: false,
  });
});

afterAll(async () => {
  await conn.close();
});

beforeEach(() => {
  sent.length = 0;
});

describe("registration and email verification", () => {
  it("sends a verification email and creates no session until verified", async () => {
    const res = await auth.api.signUpEmail({
      body: { name: "Amara", email: "amara@example.com", password: "a-long-password-1" },
    });
    expect(res.token).toBeNull();
    expect(sent[0]?.subject).toMatch(/Confirm your email/);
  });

  it("blocks sign-in before the email is verified", async () => {
    await expect(
      auth.api.signInEmail({ body: { email: "amara@example.com", password: "a-long-password-1" } }),
    ).rejects.toMatchObject({ body: { code: "EMAIL_NOT_VERIFIED" } });
  });

  it("allows sign-in after verifying the email", async () => {
    await auth.api
      .signInEmail({
        body: { email: "amara@example.com", password: "a-long-password-1" },
      })
      .catch(() => undefined); // triggers a fresh verification email (sendOnSignIn)
    const token = lastLinkTo("amara@example.com").searchParams.get("token")!;
    await auth.api.verifyEmail({ query: { token } });

    const res = await auth.api.signInEmail({
      body: { email: "amara@example.com", password: "a-long-password-1" },
    });
    expect(res.token).toBeTruthy();
    expect(res.user.emailVerified).toBe(true);
  });

  it("new users get the `user` role by default", async () => {
    await registerAndVerify("role@example.com");
    const res = await auth.api.signInEmail({
      body: { email: "role@example.com", password: "correct horse battery" },
    });
    expect((res.user as { role?: string }).role).toBe("user");
  });

  it("rejects passwords shorter than the minimum", async () => {
    await expect(
      auth.api.signUpEmail({
        body: { name: "Short", email: "short@example.com", password: "short" },
      }),
    ).rejects.toMatchObject({ body: { code: "PASSWORD_TOO_SHORT" } });
  });

  it("doesn't reveal existing accounts, and notifies the real owner", async () => {
    await registerAndVerify("owner@example.com");
    sent.length = 0;
    await expect(
      auth.api.signUpEmail({
        body: { name: "Imposter", email: "owner@example.com", password: "another-long-pass" },
      }),
    ).resolves.toBeDefined();
    expect(sent[0]?.subject).toMatch(/tried to register/);
  });

  it("rejects a wrong password", async () => {
    await expect(
      auth.api.signInEmail({ body: { email: "owner@example.com", password: "wrong-password-xx" } }),
    ).rejects.toMatchObject({ body: { code: "INVALID_EMAIL_OR_PASSWORD" } });
  });
});

describe("password reset", () => {
  it("resets the password with the emailed token, and the old one stops working", async () => {
    await registerAndVerify("reset@example.com", "old-password-123");
    await auth.api.requestPasswordReset({
      body: { email: "reset@example.com", redirectTo: "/reset-password" },
    });
    const link = lastLinkTo("reset@example.com");
    const token = link.pathname.split("/").pop()!;
    await auth.api.resetPassword({ body: { token, newPassword: "new-password-456" } });

    await expect(
      auth.api.signInEmail({ body: { email: "reset@example.com", password: "old-password-123" } }),
    ).rejects.toMatchObject({ body: { code: "INVALID_EMAIL_OR_PASSWORD" } });
    const res = await auth.api.signInEmail({
      body: { email: "reset@example.com", password: "new-password-456" },
    });
    expect(res.token).toBeTruthy();
  });

  it("rejects an invalid reset token", async () => {
    await expect(
      auth.api.resetPassword({
        body: { token: "not-a-real-token", newPassword: "whatever-123456" },
      }),
    ).rejects.toMatchObject({ body: { code: "INVALID_TOKEN" } });
  });

  it("doesn't reveal whether an email is registered", async () => {
    await expect(
      auth.api.requestPasswordReset({ body: { email: "nobody@example.com" } }),
    ).resolves.toBeDefined();
    expect(sent).toHaveLength(0);
  });
});

describe("roles and permissions", () => {
  it("users have no admin permissions", () => {
    expect(roles.user.authorize({ user: ["list"] }).success).toBe(false);
  });

  it("moderators can review reports and ban, but not change roles or delete users", () => {
    expect(roles.moderator.authorize({ report: ["review"], user: ["ban"] }).success).toBe(true);
    expect(roles.moderator.authorize({ user: ["set-role"] }).success).toBe(false);
    expect(roles.moderator.authorize({ user: ["delete"] }).success).toBe(false);
  });

  it("admins can manage roles and settings", () => {
    expect(
      roles.admin.authorize({ user: ["set-role", "delete"], settings: ["manage"] }).success,
    ).toBe(true);
  });
});

describe("form validation", () => {
  it("requires accepting the terms", () => {
    const result = registerSchema.safeParse({
      name: "Ana",
      email: "ana@example.com",
      password: "long-enough-pw",
      acceptTerms: false,
    });
    expect(result.success).toBe(false);
  });

  it("only allows same-site redirect paths", () => {
    expect(safeRedirectPath("/dashboard/profile")).toBe("/dashboard/profile");
    expect(safeRedirectPath("https://evil.example")).toBe("/dashboard");
    expect(safeRedirectPath("//evil.example")).toBe("/dashboard");
    expect(safeRedirectPath("/\\evil.example")).toBe("/dashboard");
    expect(safeRedirectPath(null)).toBe("/dashboard");
  });
});
