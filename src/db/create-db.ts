import { PGlite } from "@electric-sql/pglite";
import { drizzle as drizzlePglite } from "drizzle-orm/pglite";
import { migrate as migratePglite } from "drizzle-orm/pglite/migrator";
import { drizzle as drizzlePg, type NodePgDatabase } from "drizzle-orm/node-postgres";
import { migrate as migratePg } from "drizzle-orm/node-postgres/migrator";
import { Pool } from "pg";
import { mkdirSync } from "node:fs";
import path from "node:path";
import * as schema from "./schema";

/**
 * One typed database handle for both drivers. PGlite (local, no setup) and
 * node-postgres (Neon) expose the same Drizzle query-builder API, so the app
 * codes against a single type.
 */
export type Database = NodePgDatabase<typeof schema>;

export type DbConnection = {
  db: Database;
  driver: "pglite" | "postgres";
  migrate: () => Promise<void>;
  close: () => Promise<void>;
  /** The PGlite client (local database only). */
  pglite?: PGlite;
  /** The node-postgres pool (Neon / Postgres only). */
  pool?: Pool;
};

export const MIGRATIONS_FOLDER = path.join(process.cwd(), "drizzle");

export type DbOptions =
  /**
   * A Postgres connection string. On Neon use the pooled URL (DATABASE_URL)
   * for the app, and the direct one (DATABASE_URL_UNPOOLED) for migrations.
   */
  | { databaseUrl: string }
  /**
   * A folder path, or "memory://" for an in-memory database (tests).
   * `client` reuses a PGlite already opened on that folder (see pglite-recovery.ts).
   */
  | { pgliteDataDir: string; client?: PGlite };

/**
 * Neon's connection strings say sslmode=require. node-postgres 8 already
 * treats that as full certificate checking but warns that v9 will weaken it,
 * so ask for verify-full explicitly and keep the strict behaviour.
 */
export function strictSsl(url: string): string {
  try {
    const u = new URL(url);
    const mode = u.searchParams.get("sslmode");
    if (mode === "require" || mode === "prefer" || mode === "verify-ca") {
      u.searchParams.set("sslmode", "verify-full");
    }
    return u.toString();
  } catch {
    return url;
  }
}

export function createDb(options: DbOptions): DbConnection {
  if ("databaseUrl" in options) {
    const pool = new Pool({
      connectionString: strictSsl(options.databaseUrl),
      max: 10,
      // Close idle connections quickly: Neon scales to zero when idle, and on
      // Vercel attachDatabasePool releases them before the function suspends.
      idleTimeoutMillis: 10_000,
      // Allows for a Neon compute waking from scale-to-zero.
      connectionTimeoutMillis: 15_000,
    });
    // An idle connection closed by the server (e.g. Neon suspending) emits an
    // error on the pool; without a listener that would crash the process.
    pool.on("error", (err) => console.error("[db] idle connection error:", err.message));
    const db = drizzlePg({ client: pool, schema, casing: "snake_case" });
    return {
      db,
      driver: "postgres",
      migrate: () => migratePg(db, { migrationsFolder: MIGRATIONS_FOLDER }),
      close: () => pool.end(),
      pool,
    };
  }

  const dir = options.pgliteDataDir;
  if (!dir.includes("://")) mkdirSync(dir, { recursive: true });
  const client = options.client ?? new PGlite(dir);
  const db = drizzlePglite(client, { schema, casing: "snake_case" });
  return {
    db: db as unknown as Database,
    driver: "pglite",
    migrate: () => migratePglite(db, { migrationsFolder: MIGRATIONS_FOLDER }),
    close: () => client.close(),
    pglite: client,
  };
}
