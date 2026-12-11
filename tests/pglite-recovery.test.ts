import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { PGlite } from "@electric-sql/pglite";
import { existsSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import {
  listSnapshots,
  openPgliteWithRecovery,
  saveSnapshot,
  snapshotFolder,
} from "@/db/pglite-recovery";

const root = mkdtempSync(path.join(tmpdir(), "pglite-recovery-"));
let dir: string;
let n = 0;

beforeEach(() => {
  dir = path.join(root, `db${++n}`);
});

afterAll(() => {
  rmSync(root, { recursive: true, force: true });
});

async function count(client: PGlite) {
  const { rows } = await client.query<{ n: number }>("select count(*)::int as n from trips");
  return rows[0].n;
}

/**
 * Reproduces what a forced stop does: the control file points at a
 * checkpoint whose log data never reached the disk. Zeroing the log segments
 * gives the same "could not locate a valid checkpoint record" failure.
 */
function damage(dataDir: string) {
  const wal = path.join(dataDir, "pg_wal");
  for (const f of readdirSync(wal)) {
    if (/^[0-9A-F]{24}$/.test(f)) writeFileSync(path.join(wal, f), Buffer.alloc(16 * 1024 * 1024));
  }
}

async function makeDb(rowsBeforeSnapshot: number, rowsAfterSnapshot: number, snapshot = true) {
  const db = new PGlite(dir);
  await db.exec("create table trips (id serial primary key, name text)");
  for (let i = 0; i < rowsBeforeSnapshot; i++)
    await db.query("insert into trips (name) values ('a')");
  if (snapshot) await saveSnapshot(db, dir);
  for (let i = 0; i < rowsAfterSnapshot; i++)
    await db.query("insert into trips (name) values ('b')");
  await db.close();
}

describe("local database recovery", { timeout: 120_000 }, () => {
  it("opens a healthy database as it is", async () => {
    await makeDb(2, 1);
    const result = await openPgliteWithRecovery(dir);
    expect(result.status).toBe("ok");
    if (result.status === "unrecoverable") throw new Error("unreachable");
    expect(await count(result.client)).toBe(3);
    await result.client.close();
  });

  it("restores the newest snapshot when the folder is damaged, keeping the damaged copy", async () => {
    await makeDb(2, 1);
    damage(dir);
    await expect(new PGlite(dir).waitReady).rejects.toThrow(); // really broken

    const result = await openPgliteWithRecovery(dir);
    expect(result.status).toBe("restored");
    if (result.status !== "restored") throw new Error("unreachable");
    expect(await count(result.client)).toBe(2); // the row after the snapshot is lost
    expect(existsSync(result.damagedCopy)).toBe(true);
    await result.client.close();

    // …and the restored folder opens normally next time.
    const again = await openPgliteWithRecovery(dir);
    expect(again.status).toBe("ok");
    if (again.status === "ok") await again.client.close();
  });

  it("says so when there's no snapshot to restore, without deleting anything", async () => {
    await makeDb(1, 0, false);
    damage(dir);
    const result = await openPgliteWithRecovery(dir);
    expect(result.status).toBe("unrecoverable");
    expect(existsSync(result.status === "unrecoverable" ? result.damagedCopy : "")).toBe(true);
    expect(existsSync(dir)).toBe(false); // ready for a fresh database
  });

  it("keeps only the newest three snapshots", async () => {
    const db = new PGlite(dir);
    await db.exec("create table trips (id serial primary key)");
    for (let i = 0; i < 5; i++) {
      await db.query("insert into trips default values");
      await saveSnapshot(db, dir);
      await new Promise((r) => setTimeout(r, 5)); // distinct timestamps
    }
    await db.close();
    expect(listSnapshots(dir)).toHaveLength(3);
    expect(readdirSync(snapshotFolder(dir)).some((f) => f.endsWith(".partial"))).toBe(false);
  });
});
