import { eq } from "drizzle-orm";
import { z } from "zod";
import type { Database } from "@/db/create-db";
import { platformSetting } from "@/db/schema";
import { DEFAULT_EXCHANGE_RATE, parseRate, type ExchangeRate } from "@/lib/currency";
import {
  LAUNCH_TRIAL,
  trialPhase,
  trialWindow,
  validateTrial,
  type LaunchTrial,
} from "@/lib/launch-offer";

/**
 * The launch trial and the exchange rate, as saved in Admin → Settings. A
 * missing or damaged setting falls back to the defaults in code.
 */

export const TRIAL_KEY = "launch_trial";
export const RATE_KEY = "exchange_rate";

const trialSchema = z
  .object({
    enabled: z.boolean(),
    startDate: z.string(),
    // Older saved settings always have a date; null or missing means no end date.
    endDate: z
      .string()
      .nullish()
      .transform((v) => v || null),
    timeZone: z.string(),
  })
  .refine((t) => Object.keys(validateTrial(t)).length === 0);

const rateSchema = z.object({
  usdToCad: z.string().refine((v) => parseRate(v) !== null),
  source: z.string(),
  asOf: z.string(),
});

type Reader = Pick<Database, "select">;
type Writer = Pick<Database, "insert">;

async function read(db: Reader, key: string) {
  const [row] = await db
    .select({ value: platformSetting.value })
    .from(platformSetting)
    .where(eq(platformSetting.key, key));
  return row?.value;
}

export async function writeSetting(db: Writer, key: string, value: object, now: Date) {
  await db
    .insert(platformSetting)
    .values({ key, value, updatedAt: now })
    .onConflictDoUpdate({ target: platformSetting.key, set: { value, updatedAt: now } });
}

export async function getLaunchTrial(db: Reader): Promise<LaunchTrial> {
  const parsed = trialSchema.safeParse(await read(db, TRIAL_KEY));
  return parsed.success ? parsed.data : LAUNCH_TRIAL;
}

export async function getExchangeRate(db: Reader): Promise<ExchangeRate> {
  const parsed = rateSchema.safeParse(await read(db, RATE_KEY));
  return parsed.success ? parsed.data : DEFAULT_EXCHANGE_RATE;
}

/** A running offer. Public pages never show its end: only staff pages read the dates. */
export type ActiveTrial = {
  /** Null: no end date, free until an admin changes it. */
  endsAt: Date | null;
};

/** The trial, if it's running right now. Null once fees apply (or before it starts). */
export async function getActiveTrial(db: Reader, now = new Date()): Promise<ActiveTrial | null> {
  const trial = await getLaunchTrial(db);
  if (trialPhase(trial, now) !== "active") return null;
  return { endsAt: trialWindow(trial).endsAt };
}
