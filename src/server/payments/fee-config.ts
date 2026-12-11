import { and, desc, lte } from "drizzle-orm";
import type { Database } from "@/db/create-db";
import { feeConfiguration } from "@/db/schema";
import { validateFeeConfig, type FeeConfig, type FeeRule } from "@/lib/fees";

/** The fee rules in force at `now`, or null if none have been set up. */
export async function getActiveFeeConfig(
  db: Database,
  now = new Date(),
): Promise<FeeConfig | null> {
  const [row] = await db
    .select()
    .from(feeConfiguration)
    .where(and(lte(feeConfiguration.effectiveFrom, now)))
    .orderBy(desc(feeConfiguration.effectiveFrom), desc(feeConfiguration.version))
    .limit(1);
  if (!row) return null;
  return { version: row.version, percentBp: row.percentBp, currencyRules: row.currencyRules };
}

export async function listFeeConfigs(db: Database) {
  return db.select().from(feeConfiguration).orderBy(desc(feeConfiguration.version));
}

/**
 * Saves a new version of the fee rules. Old versions are kept so every past
 * payment can show exactly which rules it was charged under.
 */
export async function createFeeConfigVersion(
  db: Database,
  input: {
    percentBp: number;
    currencyRules: Record<string, FeeRule>;
    createdBy: string;
    note?: string;
    effectiveFrom?: Date;
  },
): Promise<{ ok: true; version: number } | { ok: false; problems: string[] }> {
  const problems = validateFeeConfig(input);
  if (problems.length) return { ok: false, problems };
  const [latest] = await db
    .select({ version: feeConfiguration.version })
    .from(feeConfiguration)
    .orderBy(desc(feeConfiguration.version))
    .limit(1);
  const version = (latest?.version ?? 0) + 1;
  await db.insert(feeConfiguration).values({
    version,
    percentBp: input.percentBp,
    currencyRules: input.currencyRules,
    createdBy: input.createdBy,
    note: input.note ?? null,
    effectiveFrom: input.effectiveFrom ?? new Date(),
  });
  return { ok: true, version };
}
