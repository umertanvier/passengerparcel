import "server-only";
import { DEV_AUTH_SECRET, env } from "@/env";
import { getDb } from "@/db";
import { getEmailSender } from "@/server/email";
import type { AlertDeps } from "./service";

export function getAlertDeps(): AlertDeps {
  return {
    db: getDb(),
    send: getEmailSender(),
    siteUrl: env.NEXT_PUBLIC_SITE_URL,
    secret: env.BETTER_AUTH_SECRET ?? DEV_AUTH_SECRET,
  };
}

export function unsubscribeSecret() {
  return env.BETTER_AUTH_SECRET ?? DEV_AUTH_SECRET;
}
