/**
 * Runs the alerts job once: matches newly published listings to saved
 * searches and sends due alert emails. Production runs it every 10 minutes
 * via /api/cron/alerts. Stop `npm run dev` first when using local PGlite
 * (or open http://localhost:3000/api/cron/alerts while it's running instead).
 */
import "./load-env";
import { DEV_AUTH_SECRET, parseEnv } from "../src/env";
import { createDb } from "../src/db/create-db";
import { devMailboxSender, resendSender } from "../src/server/email/send";
import { runAlertsJob } from "../src/server/alerts/service";

async function main() {
  const env = parseEnv(process.env);
  const conn = createDb(
    env.DATABASE_URL ? { databaseUrl: env.DATABASE_URL } : { pgliteDataDir: env.PGLITE_DATA_DIR },
  );
  try {
    const result = await runAlertsJob({
      db: conn.db,
      send: env.RESEND_API_KEY
        ? resendSender(env.RESEND_API_KEY, env.EMAIL_FROM)
        : devMailboxSender(),
      siteUrl: env.NEXT_PUBLIC_SITE_URL,
      secret: env.BETTER_AUTH_SECRET ?? DEV_AUTH_SECRET,
    });
    console.log("✓ Alerts job:", result);
    if (!env.RESEND_API_KEY) {
      console.log(
        "  (No RESEND_API_KEY: emails were not delivered. Use the running app's cron URL to see them in /dev/mailbox.)",
      );
    }
  } finally {
    await conn.close();
  }
}

main().catch((err) => {
  console.error("✗ Alerts job failed:", err);
  process.exit(1);
});
