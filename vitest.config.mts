import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: { tsconfigPaths: true },
  test: {
    environment: "node",
    include: ["src/**/*.test.ts", "tests/**/*.test.ts"],
    // Each test file starts an in-memory Postgres and runs every migration;
    // with many files starting at once that can take over the 10 s default.
    hookTimeout: 30_000,
    // `server-only` throws outside a React Server environment; stub it in tests.
    alias: { "server-only": fileURLToPath(new URL("./tests/stubs/empty.ts", import.meta.url)) },
  },
});
