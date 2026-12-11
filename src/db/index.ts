import "server-only";
import { attachDatabasePool } from "@vercel/functions";
import { env } from "@/env";
import { createDb, type Database, type DbConnection } from "./create-db";
import { startSnapshotTimer } from "./pglite-recovery";

/**
 * Shared database connection for the Next.js server.
 *
 * Opened lazily on first use, so builds and static pages never touch the
 * database. Cached on globalThis so hot reloads in development reuse one
 * connection (PGlite allows only one open handle per data folder).
 */
const globalForDb = globalThis as unknown as { __travelspaceDb?: DbConnection };

export function getConnection(): DbConnection {
  if (!globalForDb.__travelspaceDb) {
    const conn = createDb(
      env.DATABASE_URL ? { databaseUrl: env.DATABASE_URL } : { pgliteDataDir: env.PGLITE_DATA_DIR },
    );
    globalForDb.__travelspaceDb = conn;
    // Vercel Fluid compute: release idle Neon connections before the function
    // instance suspends (Neon's recommended setup for node-postgres on Vercel).
    // Does nothing outside Vercel.
    if (conn.pool) attachDatabasePool(conn.pool);
    if (conn.pglite && !env.PGLITE_DATA_DIR.includes("://")) {
      const finalSnapshot = startSnapshotTimer(conn.pglite, env.PGLITE_DATA_DIR);
      closeOnExit(conn, finalSnapshot);
    }
  }
  return globalForDb.__travelspaceDb;
}

/**
 * PGlite keeps data in this process. On Ctrl+C, take a last snapshot and
 * close it cleanly. A forced kill can't be caught, which is why snapshots are
 * also taken every few minutes: `npm run dev` restores the newest one if the
 * folder won't open (see pglite-recovery.ts).
 */
function closeOnExit(conn: DbConnection, finalSnapshot: () => Promise<void>) {
  let closing = false;
  const shutdown = (signal: NodeJS.Signals) => {
    if (closing) return;
    closing = true;
    finalSnapshot()
      .catch(() => {})
      .then(() => conn.close())
      .catch(() => {})
      .finally(() => process.kill(process.pid, signal));
  };
  for (const signal of ["SIGINT", "SIGTERM"] as const) process.once(signal, shutdown);
}

export function getDb(): Database {
  return getConnection().db;
}
