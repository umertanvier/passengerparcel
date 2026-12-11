/**
 * Fee rules (PLAN.md decisions 2, 2a, 2b) until the admin screen arrives in M7.
 * Every change saves a NEW version; old versions stay so past payments keep
 * their exact rules.
 *
 *   npm run fees -- show
 *   npm run fees -- set-percent 2 --note "Board decision 2027-01"
 *   npm run fees -- set-currency GBP --min 2.00 --max 20.00 --note "..."
 *   npm run fees -- remove-currency GBP --note "..."
 *
 * Only add currencies your payment provider supports. Stop `npm run dev`
 * first when using the local PGlite database.
 */
import "./load-env";
import { eq } from "drizzle-orm";
import { parseEnv } from "../src/env";
import { createDb } from "../src/db/create-db";
import { currency } from "../src/db/schema";
import { formatPercent } from "../src/lib/fees";
import { formatMoney, toMinorUnits } from "../src/lib/listing-rules";
import {
  createFeeConfigVersion,
  getActiveFeeConfig,
  listFeeConfigs,
} from "../src/server/payments/fee-config";

function arg(flag: string, args: string[]) {
  const i = args.indexOf(flag);
  return i >= 0 ? args[i + 1] : undefined;
}

async function main() {
  const [command, ...rest] = process.argv.slice(2);
  const note = arg("--note", rest);
  const positional = rest.filter((a, i) => !a.startsWith("--") && !rest[i - 1]?.startsWith("--"));
  const env = parseEnv(process.env);
  const conn = createDb(
    env.DATABASE_URL ? { databaseUrl: env.DATABASE_URL } : { pgliteDataDir: env.PGLITE_DATA_DIR },
  );
  const { db } = conn;
  const createdBy = `cli:${process.env.USERNAME ?? process.env.USER ?? "unknown"}`;

  try {
    const current = await getActiveFeeConfig(db);
    const save = async (
      percentBp: number,
      currencyRules: NonNullable<typeof current>["currencyRules"],
    ) => {
      const result = await createFeeConfigVersion(db, {
        percentBp,
        currencyRules,
        createdBy,
        note,
      });
      if (!result.ok) throw new Error(result.problems.join("\n"));
      console.log(`✓ Saved fee rules version ${result.version}. New checkouts use it now.`);
    };

    switch (command) {
      case "show": {
        if (!current) {
          console.log("No fee rules yet. Run `npm run db:seed`, or set them with this command.");
          break;
        }
        const all = await listFeeConfigs(db);
        const minor = Object.fromEntries(
          (await db.select().from(currency)).map((c) => [c.code, c.minorUnits]),
        );
        console.log(
          `Active: version ${current.version}, ${formatPercent(current.percentBp)} of listing value`,
        );
        for (const [code, rule] of Object.entries(current.currencyRules)) {
          const m = minor[code] ?? 2;
          console.log(
            `  ${code}  min ${formatMoney(rule.minMinor, code, m)}  max ${formatMoney(rule.maxMinor, code, m)}`,
          );
        }
        console.log(
          `\nHistory: ${all.map((v) => `v${v.version} (${v.createdBy}${v.note ? `: ${v.note}` : ""})`).join("\n         ")}`,
        );
        break;
      }
      case "set-percent": {
        if (!current) throw new Error("No fee rules yet. Run `npm run db:seed` first.");
        const pct = Number(positional[0]);
        if (!Number.isFinite(pct))
          throw new Error("Usage: set-percent <percent>, e.g. set-percent 2");
        await save(Math.round(pct * 100), current.currencyRules);
        break;
      }
      case "set-currency": {
        if (!current) throw new Error("No fee rules yet. Run `npm run db:seed` first.");
        const code = positional[0]?.toUpperCase();
        const [cur] = code ? await db.select().from(currency).where(eq(currency.code, code)) : [];
        if (!cur) throw new Error("Usage: set-currency <CODE> --min <amount> --max <amount>");
        const min = toMinorUnits(arg("--min", rest) ?? "", cur.minorUnits);
        const max = toMinorUnits(arg("--max", rest) ?? "", cur.minorUnits);
        if (min === null || max === null)
          throw new Error("--min and --max must be amounts, e.g. 2.00");
        await save(current.percentBp, {
          ...current.currencyRules,
          [code!]: { minMinor: min, maxMinor: max },
        });
        break;
      }
      case "remove-currency": {
        if (!current) throw new Error("No fee rules yet.");
        const code = positional[0]?.toUpperCase();
        if (!code || !current.currencyRules[code])
          throw new Error(`${code ?? "?"} has no fee rule.`);
        const restRules = Object.fromEntries(
          Object.entries(current.currencyRules).filter(([c]) => c !== code),
        );
        await save(current.percentBp, restRules);
        break;
      }
      default:
        console.log(
          'Commands: show | set-percent <n> | set-currency <CODE> --min <a> --max <b> | remove-currency <CODE>  [--note "why"]',
        );
    }
  } finally {
    await conn.close();
  }
}

main().catch((err) => {
  console.error(`✗ ${err instanceof Error ? err.message : err}`);
  process.exit(1);
});
