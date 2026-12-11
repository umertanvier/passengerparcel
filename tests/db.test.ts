import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { createDb, type DbConnection } from "@/db/create-db";
import { platformSetting } from "@/db/schema";

describe("database (in-memory PGlite)", () => {
  let conn: DbConnection;

  beforeAll(async () => {
    conn = createDb({ pgliteDataDir: "memory://" });
    await conn.migrate();
  });

  afterAll(async () => {
    await conn.close();
  });

  it("applies migrations and round-trips a platform setting", async () => {
    await conn.db.insert(platformSetting).values({ key: "listing.expiry", value: { days: 1 } });
    const [row] = await conn.db
      .select()
      .from(platformSetting)
      .where(eq(platformSetting.key, "listing.expiry"));
    expect(row?.value).toEqual({ days: 1 });
    expect(row?.updatedAt).toBeInstanceOf(Date);
  });
});
