/**
 * Applies pending migrations from ./drizzle.
 * Uses the database in DATABASE_URL if set (over the direct connection,
 * DATABASE_URL_UNPOOLED, when there is one, as Neon recommends for
 * migrations), otherwise the local PGlite folder.
 * For PGlite, stop `npm run dev` first: only one process may open the folder.
 *
 * Runs first in `npm run dev`, so it also repairs the local database: if the
 * folder won't open (usually after the dev server was force-stopped), the
 * damaged folder is set aside and the newest snapshot is restored.
 */
import "./load-env";
import { parseEnv } from "../src/env";
import { createDb, type DbConnection } from "../src/db/create-db";
import { openPgliteWithRecovery } from "../src/db/pglite-recovery";
import { loadVerifiedNumbers } from "../src/server/help/service";

async function connect(): Promise<DbConnection> {
  const env = parseEnv(process.env);
  if (env.DATABASE_URL) {
    return createDb({ databaseUrl: env.DATABASE_URL_UNPOOLED ?? env.DATABASE_URL });
  }

  const dir = env.PGLITE_DATA_DIR;
  const opened = await openPgliteWithRecovery(dir);
  if (opened.status === "restored") {
    console.warn(
      `! The local database couldn't be opened (the dev server was probably force-stopped).\n` +
        `  Restored the latest snapshot: ${opened.snapshot}\n` +
        `  Changes made after that snapshot are lost. The damaged folder was kept at ${opened.damagedCopy}`,
    );
  }
  if (opened.status === "unrecoverable") {
    console.warn(
      `! The local database couldn't be opened and there was no snapshot to restore.\n` +
        `  Starting a fresh, empty database. The damaged folder was kept at ${opened.damagedCopy}`,
    );
    return createDb({ pgliteDataDir: dir });
  }
  return createDb({ pgliteDataDir: dir, client: opened.client });
}

async function main() {
  const conn = await connect();
  try {
    await conn.migrate();
    console.log(`✓ Migrations applied (${conn.driver})`);
    // Runs here as well as in the seed, because deployments don't run the seed.
    const numbers = await loadVerifiedNumbers(conn.db);
    if (numbers) console.log(`✓ Published ${numbers} verified emergency numbers`);
  } finally {
    await conn.close();
  }
}

main().catch((err) => {
  console.error("✗ Migration failed:", err);
  process.exit(1);
});
