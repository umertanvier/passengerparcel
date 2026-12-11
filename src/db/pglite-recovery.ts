import { PGlite } from "@electric-sql/pglite";
import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import path from "node:path";

/**
 * Keeps the local (development) PGlite database recoverable.
 *
 * PGlite runs Postgres inside the Node process. If that process is killed
 * mid-write (closing a terminal, a forced stop), the folder can be left with a
 * checkpoint record pointing at log data that never reached the disk, and
 * Postgres refuses to open it ("PGlite failed to initialize properly").
 * No signal handler can catch a forced kill, so instead we:
 *
 *  1. take a consistent snapshot every few minutes while the dev server runs
 *     (only when something changed), and when the database closes cleanly;
 *  2. when the folder won't open, set it aside and restore the newest snapshot.
 *
 * Development only. Production uses hosted Postgres.
 */

const KEEP_SNAPSHOTS = 3;
const SNAPSHOT_SUFFIX = ".tar.gz";

export function snapshotFolder(dataDir: string) {
  return `${dataDir.replace(/[\\/]+$/, "")}-snapshots`;
}

function timestamp() {
  return new Date().toISOString().replace(/[:.]/g, "-");
}

/** Newest first. */
export function listSnapshots(dataDir: string): string[] {
  const dir = snapshotFolder(dataDir);
  if (!existsSync(dir)) return [];
  return readdirSync(dir)
    .filter((f) => f.startsWith("snapshot-") && f.endsWith(SNAPSHOT_SUFFIX))
    .sort()
    .reverse()
    .map((f) => path.join(dir, f));
}

/**
 * Writes a consistent snapshot (PGlite checkpoints, then tars the folder).
 * Written to a temp file and renamed, so a kill mid-save never leaves a
 * half-written snapshot. Keeps the newest few.
 */
export async function saveSnapshot(client: PGlite, dataDir: string): Promise<string> {
  const dir = snapshotFolder(dataDir);
  mkdirSync(dir, { recursive: true });
  const blob = await client.dumpDataDir("gzip");
  const file = path.join(dir, `snapshot-${timestamp()}${SNAPSHOT_SUFFIX}`);
  const tmp = `${file}.partial`;
  writeFileSync(tmp, Buffer.from(await blob.arrayBuffer()));
  renameSync(tmp, file);
  for (const old of listSnapshots(dataDir).slice(KEEP_SNAPSHOTS)) rmSync(old, { force: true });
  return file;
}

async function opens(client: PGlite) {
  try {
    await client.waitReady;
    await client.query("select 1");
    return true;
  } catch {
    await client.close().catch(() => {});
    return false;
  }
}

export type OpenResult =
  | { status: "ok"; client: PGlite }
  | { status: "restored"; client: PGlite; snapshot: string; damagedCopy: string }
  | { status: "unrecoverable"; damagedCopy: string };

/**
 * Opens the local database. If it's damaged, moves it to
 * `<dataDir>-damaged-<time>` (never deletes it) and restores the newest
 * snapshot that loads. Call this before anything else opens the folder.
 */
export async function openPgliteWithRecovery(dataDir: string): Promise<OpenResult> {
  mkdirSync(dataDir, { recursive: true });
  const client = new PGlite(dataDir);
  if (await opens(client)) return { status: "ok", client };

  const damagedCopy = `${dataDir.replace(/[\\/]+$/, "")}-damaged-${timestamp()}`;
  renameSync(dataDir, damagedCopy);

  for (const snapshot of listSnapshots(dataDir)) {
    rmSync(dataDir, { recursive: true, force: true });
    mkdirSync(dataDir, { recursive: true });
    const restored = new PGlite(dataDir, {
      loadDataDir: new Blob([readFileSync(snapshot)]),
    });
    if (await opens(restored))
      return { status: "restored", client: restored, snapshot, damagedCopy };
  }
  rmSync(dataDir, { recursive: true, force: true });
  return { status: "unrecoverable", damagedCopy };
}

/** The write-ahead-log position: changes whenever data changes. */
async function walPosition(client: PGlite): Promise<string> {
  const { rows } = await client.query<{ lsn: string }>("select pg_current_wal_lsn()::text as lsn");
  return rows[0]?.lsn ?? "";
}

/**
 * While the dev server runs, snapshots the database every `everyMs` if
 * anything changed since the last snapshot. The timer never keeps the
 * process alive. Returns a function that takes a final snapshot (if needed)
 * and stops the timer.
 */
export function startSnapshotTimer(
  client: PGlite,
  dataDir: string,
  everyMs = 5 * 60 * 1000,
): () => Promise<void> {
  let lastSaved = "";
  let running = false;

  async function snapshotIfChanged() {
    if (running) return;
    running = true;
    try {
      const lsn = await walPosition(client);
      if (lsn === lastSaved) return;
      await saveSnapshot(client, dataDir);
      // The snapshot's own checkpoint moves the log on, so read it again.
      lastSaved = await walPosition(client);
    } catch (error) {
      console.warn("[db] Local database snapshot failed:", error);
    } finally {
      running = false;
    }
  }

  // A first snapshot shortly after start-up, then on the interval.
  const first = setTimeout(snapshotIfChanged, 30_000);
  const timer = setInterval(snapshotIfChanged, everyMs);
  first.unref();
  timer.unref();

  return async () => {
    clearTimeout(first);
    clearInterval(timer);
    await snapshotIfChanged();
  };
}
