import "server-only";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { DEV_AUTH_SECRET, env } from "@/env";
import { getDb } from "@/db";
import { getEmailSender } from "@/server/email";
import { FACEBOOK_SIGN_IN_ENABLED, type SocialProviderId } from "@/lib/social-sign-in";
import { createAuth, type Auth } from "./create-auth";
import type { RoleName } from "./permissions";

/**
 * The app's Better Auth instance. Created lazily on first use so builds never
 * open the database, and cached on globalThis across dev hot reloads.
 */
const globalForAuth = globalThis as unknown as { __travelspaceAuth?: Auth };

export function getAuth(): Auth {
  globalForAuth.__travelspaceAuth ??= createAuth({
    db: getDb(),
    baseURL: env.NEXT_PUBLIC_SITE_URL,
    secret: env.BETTER_AUTH_SECRET ?? DEV_AUTH_SECRET,
    sendEmail: getEmailSender(),
    turnstileSecretKey: env.TURNSTILE_SECRET_KEY,
    production: env.APP_ENV === "production",
    google: credentials(env.GOOGLE_CLIENT_ID, env.GOOGLE_CLIENT_SECRET),
    facebook: FACEBOOK_SIGN_IN_ENABLED
      ? credentials(env.FACEBOOK_CLIENT_ID, env.FACEBOOK_CLIENT_SECRET)
      : undefined,
  });
  return globalForAuth.__travelspaceAuth;
}

function credentials(clientId?: string, clientSecret?: string) {
  return clientId && clientSecret ? { clientId, clientSecret } : undefined;
}

/** Which one-click sign-in buttons to show: switched on, with keys set. */
export function enabledSocialProviders(): SocialProviderId[] {
  const ids: SocialProviderId[] = [];
  if (env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET) ids.push("google");
  if (FACEBOOK_SIGN_IN_ENABLED && env.FACEBOOK_CLIENT_ID && env.FACEBOOK_CLIENT_SECRET)
    ids.push("facebook");
  return ids;
}

export type SessionUser = {
  id: string;
  name: string;
  email: string;
  emailVerified: boolean;
  role: RoleName;
  createdAt: Date;
};

/** Current signed-in user, or null. Reads request cookies, so call it inside <Suspense>. */
export async function getCurrentUser(): Promise<SessionUser | null> {
  const session = await getAuth().api.getSession({ headers: await headers() });
  if (!session) return null;
  const u = session.user;
  return {
    id: u.id,
    name: u.name,
    email: u.email,
    emailVerified: u.emailVerified,
    role: (u.role as RoleName | undefined) ?? "user",
    createdAt: u.createdAt,
  };
}

/** Like getCurrentUser, but redirects to sign-in when there's no session. */
export async function requireUser(returnTo: string): Promise<SessionUser> {
  const user = await getCurrentUser();
  if (!user) redirect(`/sign-in?next=${encodeURIComponent(returnTo)}`);
  return user;
}
