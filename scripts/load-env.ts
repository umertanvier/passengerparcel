/**
 * Import this FIRST in every script. Loads .env.local and the other env files
 * exactly as Next.js does for the app, so scripts (migrate, seed, jobs…) use
 * the same database as `next dev`: the Neon branch in .env.local if there is
 * one, otherwise the local PGlite folder. Variables already set in the
 * environment always win (the e2e tests rely on that).
 */
import { loadEnvConfig } from "@next/env";

loadEnvConfig(process.cwd(), process.env.NODE_ENV !== "production", {
  info: () => {},
  error: console.error,
});
