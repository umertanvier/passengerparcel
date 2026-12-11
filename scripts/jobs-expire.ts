/**
 * Runs the expiry job once: expires listings whose departure date has passed
 * and cancels unfinished checkouts. In production this runs hourly via
 * /api/cron/expire (see vercel.json). Stop `npm run dev` first when using PGlite.
 */
import "./load-env";
import { parseEnv } from "../src/env";
import { createDb } from "../src/db/create-db";
import { pruneAnalytics } from "../src/server/admin/analytics";
import { runExpiryJob } from "../src/server/payments/service";

async function main() {
  const env = parseEnv(process.env);
  const conn = createDb(
    env.DATABASE_URL ? { databaseUrl: env.DATABASE_URL } : { pgliteDataDir: env.PGLITE_DATA_DIR },
  );
  try {
    const result = await runExpiryJob(conn.db);
    console.log(
      `✓ Expired ${result.expiredListings} listings, cancelled ${result.cancelledPayments} unfinished checkouts`,
    );
    const pruned = await pruneAnalytics(conn.db);
    console.log(
      `✓ Deleted ${pruned.searchEvents} old search events and ${pruned.contactReveals} old contact reveals`,
    );
  } finally {
    await conn.close();
  }
}

main().catch((err) => {
  console.error("✗ Expiry job failed:", err);
  process.exit(1);
});
