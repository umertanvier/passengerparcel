/**
 * Config entry for the Better Auth CLI (`npm run auth:schema`), which
 * generates the auth tables into src/db/auth-schema.ts. Uses a throwaway
 * in-memory database. Not used by the running app.
 */
import { createDb } from "../src/db/create-db";
import { createAuth } from "../src/server/auth/create-auth";

export const auth = createAuth({
  db: createDb({ pgliteDataDir: "memory://" }).db,
  baseURL: "http://localhost:3000",
  secret: "cli-only-secret-cli-only-secret-0000",
  sendEmail: async () => {},
  production: true, // include the rate-limit table
});
