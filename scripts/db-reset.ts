/**
 * Development only: rebuilds the local PGlite database. The old folder is
 * kept (renamed with a timestamp), never deleted. Use this if the dev server
 * was force-stopped and the database won't open ("PGlite failed to initialize")
 * and `npm run dev` couldn't restore a snapshot.
 *
 *   npm run db:reset
 */
import "./load-env";
import "./refuse-production";
import { existsSync, renameSync } from "node:fs";
import { execSync } from "node:child_process";
import { parseEnv } from "../src/env";
import { snapshotFolder } from "../src/db/pglite-recovery";

const env = parseEnv(process.env);
if (env.APP_ENV === "production" || env.DATABASE_URL) {
  console.error("✗ db:reset only works on the local PGlite database.");
  process.exit(1);
}

const dir = env.PGLITE_DATA_DIR;
if (existsSync(dir)) {
  const backup = `${dir}-backup-${new Date().toISOString().replace(/[:.]/g, "-")}`;
  renameSync(dir, backup);
  console.log(`✓ Moved the old database to ${backup}`);
  // Its snapshots belong to the old database, so they go with it.
  if (existsSync(snapshotFolder(dir))) renameSync(snapshotFolder(dir), snapshotFolder(backup));
}
execSync("npm run db:migrate && npm run db:seed", { stdio: "inherit" });
console.log("✓ Fresh local database ready. Accounts and listings start empty.");
