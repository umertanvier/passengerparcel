import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { nextCookies } from "better-auth/next-js";
import { admin, captcha } from "better-auth/plugins";
import type { Database } from "@/db/create-db";
import * as schema from "@/db/schema";
import { socialDisplayName } from "@/lib/social-sign-in";
import { PASSWORD_MAX, PASSWORD_MIN } from "@/lib/validation/auth";
import type { EmailSender } from "@/server/email/send";
import {
  deleteAccountEmail,
  existingAccountEmail,
  resetPasswordEmail,
  verificationEmail,
} from "@/server/email/templates";
import { IP_HEADERS } from "@/server/privacy";
import { ac, roles } from "./permissions";

export type CreateAuthOptions = {
  db: Database;
  baseURL: string;
  secret: string;
  sendEmail: EmailSender;
  /** Cloudflare Turnstile secret. When set, sign-up, sign-in and reset require a captcha token. */
  turnstileSecretKey?: string;
  /** Use database-backed rate limits (shared across server instances). */
  production: boolean;
  /** One-click sign-in providers. Each is on only when its credentials are given. */
  google?: OAuthCredentials;
  facebook?: OAuthCredentials;
};

export type OAuthCredentials = { clientId: string; clientSecret: string };

/**
 * Builds the Better Auth instance. A factory (rather than a module-level
 * singleton) so tests can run it against an in-memory database.
 */
export function createAuth(opts: CreateAuthOptions) {
  const { sendEmail } = opts;

  return betterAuth({
    appName: "PassengerParcel",
    baseURL: opts.baseURL,
    secret: opts.secret,
    database: drizzleAdapter(opts.db, { provider: "pg", schema }),

    emailAndPassword: {
      enabled: true,
      requireEmailVerification: true,
      minPasswordLength: PASSWORD_MIN,
      maxPasswordLength: PASSWORD_MAX,
      revokeSessionsOnPasswordReset: true,
      resetPasswordTokenExpiresIn: 60 * 60,
      sendResetPassword: async ({ user, url }) => {
        await sendEmail(resetPasswordEmail(user.email, url));
      },
      // Registering with an existing email looks identical to a new sign-up
      // (no account enumeration). The real owner gets a heads-up instead.
      onExistingUserSignUp: async ({ user }) => {
        await sendEmail(existingAccountEmail(user.email));
      },
    },

    emailVerification: {
      sendOnSignUp: true,
      sendOnSignIn: true,
      autoSignInAfterVerification: true,
      expiresIn: 60 * 60,
      sendVerificationEmail: async ({ user, url }) => {
        await sendEmail(verificationEmail(user.email, user.name, url));
      },
    },

    socialProviders: {
      ...(opts.google && {
        google: {
          ...opts.google,
          // Always show Google's account chooser, so a shared computer
          // doesn't silently sign in whoever used it last.
          prompt: "select_account" as const,
          // Listings show the display name, so start with the first name only.
          // Profile photos aren't stored or shown anywhere.
          mapProfileToUser: (profile: { given_name?: string; name?: string }) => ({
            name: socialDisplayName(profile.given_name, profile.name),
            image: undefined,
          }),
        },
      }),
      ...(opts.facebook && {
        facebook: {
          ...opts.facebook,
          fields: ["first_name"],
          mapProfileToUser: (profile: { first_name?: string; name?: string }) => ({
            name: socialDisplayName(profile.first_name, profile.name),
            image: undefined,
          }),
        },
      }),
    },

    account: {
      // We never call Google or Facebook after sign-in, but Better Auth keeps
      // their tokens. Encrypt them so a database leak doesn't expose them.
      encryptOAuthTokens: true,
      accountLinking: {
        enabled: true,
        // Google confirms the email it shares, so signing in with Google joins
        // an existing account that has the same (already confirmed) email.
        // Facebook doesn't promise the email is confirmed, so it's never
        // joined automatically: that could hand someone else's account to
        // whoever typed that email into Facebook. Facebook still works for
        // new accounts (we email a confirmation link, as for a password sign-up).
        trustedProviders: ["google"],
        requireLocalEmailVerified: true,
        allowDifferentEmails: false,
        // Never let someone remove their last way to sign in.
        allowUnlinkingAll: false,
      },
    },

    user: {
      deleteUser: {
        enabled: true,
        deleteTokenExpiresIn: 60 * 60 * 24,
        sendDeleteAccountVerification: async ({ user, url }) => {
          await sendEmail(deleteAccountEmail(user.email, url));
        },
      },
    },

    session: {
      expiresIn: 60 * 60 * 24 * 30, // 30 days
      updateAge: 60 * 60 * 24, // refresh daily
    },

    rateLimit: {
      enabled: true,
      storage: opts.production ? "database" : "memory",
      window: 60,
      max: 100,
      customRules: {
        "/sign-in/email": { window: 60, max: 5 },
        "/sign-up/email": { window: 60 * 10, max: 5 },
        "/request-password-reset": { window: 60 * 10, max: 3 },
        "/send-verification-email": { window: 60 * 10, max: 3 },
        "/change-password": { window: 60 * 10, max: 5 },
        "/delete-user": { window: 60 * 10, max: 3 },
        "/sign-in/social": { window: 60, max: 10 },
        "/link-social": { window: 60 * 10, max: 10 },
      },
    },

    advanced: {
      useSecureCookies: opts.baseURL.startsWith("https://"),
      ipAddress: { ipAddressHeaders: IP_HEADERS },
    },

    plugins: [
      admin({ ac, roles, defaultRole: "user", adminRoles: ["admin"] }),
      ...(opts.turnstileSecretKey
        ? [
            captcha({
              provider: "cloudflare-turnstile",
              secretKey: opts.turnstileSecretKey,
              endpoints: ["/sign-up/email", "/sign-in/email", "/request-password-reset"],
            }),
          ]
        : []),
      nextCookies(), // must be last
    ],
  });
}

export type Auth = ReturnType<typeof createAuth>;
