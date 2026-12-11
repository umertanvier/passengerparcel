/**
 * Country/route enablement (spec §12.2) until the admin screen arrives in M7.
 * Every change records who made it, when, and the review basis.
 *
 *   npm run routes -- list
 *   npm run routes -- enable-country GB --note "Reviewed by counsel, ref 2026-14"
 *   npm run routes -- disable-country GB --note "Pending review"
 *   npm run routes -- enable-route GB NG --note "..."
 *   npm run routes -- disable-route GB NG --note "..."
 *   npm run routes -- clear-route GB NG
 *
 * Stop `npm run dev` first when using the local PGlite database.
 */
import "./load-env";
import { and, eq } from "drizzle-orm";
import { parseEnv } from "../src/env";
import { createDb } from "../src/db/create-db";
import { country, routeRule } from "../src/db/schema";

function arg(flag: string, args: string[]) {
  const i = args.indexOf(flag);
  return i >= 0 ? args[i + 1] : undefined;
}

async function main() {
  const [command, ...rest] = process.argv.slice(2);
  const note = arg("--note", rest);
  const positional = rest.filter((a, i) => !a.startsWith("--") && rest[i - 1] !== "--note");
  const [a, b] = positional.map((c) => c.toUpperCase());
  const env = parseEnv(process.env);
  const conn = createDb(
    env.DATABASE_URL ? { databaseUrl: env.DATABASE_URL } : { pgliteDataDir: env.PGLITE_DATA_DIR },
  );
  const { db } = conn;
  const reviewedBy = `cli:${process.env.USERNAME ?? process.env.USER ?? "unknown"}`;

  try {
    switch (command) {
      case "list": {
        const enabled = await db
          .select({ code: country.code, name: country.name, note: country.reviewNote })
          .from(country)
          .where(eq(country.listingsEnabled, true));
        const rules = await db.select().from(routeRule);
        console.log(`Enabled countries (${enabled.length}):`);
        for (const c of enabled)
          console.log(`  ${c.code}  ${c.name}  ${c.note ? `— ${c.note}` : ""}`);
        console.log(`Route rules (${rules.length}):`);
        for (const r of rules)
          console.log(
            `  ${r.originCountry} → ${r.destinationCountry}: ${r.status}  ${r.reviewNote ?? ""}`,
          );
        break;
      }
      case "enable-country":
      case "disable-country": {
        if (!a || !note) throw new Error(`Usage: ${command} <CC> --note "<review basis>"`);
        const res = await db
          .update(country)
          .set({
            listingsEnabled: command === "enable-country",
            reviewedAt: new Date(),
            reviewedBy,
            reviewNote: note,
          })
          .where(eq(country.code, a))
          .returning({ code: country.code });
        if (!res.length) throw new Error(`Unknown country code ${a}`);
        console.log(`✓ ${a} ${command === "enable-country" ? "enabled" : "disabled"}`);
        break;
      }
      case "enable-route":
      case "disable-route": {
        if (!a || !b || !note)
          throw new Error(`Usage: ${command} <FROM> <TO> --note "<review basis>"`);
        const status = command === "enable-route" ? "enabled" : "disabled";
        await db
          .insert(routeRule)
          .values({ originCountry: a, destinationCountry: b, status, reviewNote: note, reviewedBy })
          .onConflictDoUpdate({
            target: [routeRule.originCountry, routeRule.destinationCountry],
            set: { status, reviewNote: note, reviewedBy, reviewedAt: new Date() },
          });
        console.log(`✓ Route ${a} → ${b} ${status}`);
        break;
      }
      case "clear-route": {
        if (!a || !b) throw new Error("Usage: clear-route <FROM> <TO>");
        await db
          .delete(routeRule)
          .where(and(eq(routeRule.originCountry, a), eq(routeRule.destinationCountry, b)));
        console.log(`✓ Route rule ${a} → ${b} removed (country settings apply again)`);
        break;
      }
      default:
        console.log(
          "Commands: list | enable-country | disable-country | enable-route | disable-route | clear-route",
        );
        process.exitCode = 1;
    }
  } finally {
    await conn.close();
  }
}

main().catch((err) => {
  console.error("✗", err instanceof Error ? err.message : err);
  process.exit(1);
});
