/**
 * Import this FIRST in development-only scripts. Imports run in order, so
 * this exits before anything else (including environment checks) can run.
 */
if (process.env.APP_ENV === "production") {
  console.error(
    "✗ This command is for development and demos only. Refusing to run with APP_ENV=production.",
  );
  process.exit(1);
}
export {};
