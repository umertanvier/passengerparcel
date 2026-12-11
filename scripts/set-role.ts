/**
 * Sets a user's role: npm run user:set-role -- someone@example.com admin
 * Roles: user | moderator | admin. Stop `npm run dev` first when using PGlite.
 */
import "./load-env";
import { eq } from "drizzle-orm";
import { parseEnv } from "../src/env";
import { createDb } from "../src/db/create-db";
import { user } from "../src/db/schema";
import { ROLE_NAMES, type RoleName } from "../src/server/auth/permissions";

async function main() {
  const [email, role] = process.argv.slice(2);
  if (!email || !ROLE_NAMES.includes(role as RoleName)) {
    console.error(`Usage: npm run user:set-role -- <email> <${ROLE_NAMES.join("|")}>`);
    process.exit(1);
  }
  const env = parseEnv(process.env);
  const conn = createDb(
    env.DATABASE_URL ? { databaseUrl: env.DATABASE_URL } : { pgliteDataDir: env.PGLITE_DATA_DIR },
  );
  try {
    const updated = await conn.db
      .update(user)
      .set({ role })
      .where(eq(user.email, email.trim().toLowerCase()))
      .returning({ id: user.id });
    if (updated.length === 0) {
      console.error(`✗ No user with email ${email}`);
      process.exitCode = 1;
    } else {
      console.log(`✓ ${email} is now: ${role}`);
    }
  } finally {
    await conn.close();
  }
}

main().catch((err) => {
  console.error("✗ Failed:", err);
  process.exit(1);
});
