/**
 * The currencies new listings and listing fees can use, and the exchange rate
 * between them. Pure functions only.
 *
 * Every listing and payment is stored, and charged, in its own currency. The
 * rate is never used to change a stored amount: it only produces figures that
 * are labelled as approximate.
 */

/** Each must be one PayPal can charge in (see PAYPAL_CURRENCY_DECIMALS). */
export const SUPPORTED_CURRENCIES = ["USD", "CAD", "GBP"] as const;
export type SupportedCurrency = (typeof SUPPORTED_CURRENCIES)[number];

export function isSupportedCurrency(code: string): code is SupportedCurrency {
  return (SUPPORTED_CURRENCIES as readonly string[]).includes(code);
}

/** The two currencies the saved exchange rate links. Others are never converted. */
export type RatedCurrency = "USD" | "CAD";

export type ExchangeRate = {
  /** Canadian dollars for one US dollar, as a decimal string so nothing is lost: "1.4371". */
  usdToCad: string;
  /** Where it came from, e.g. "Bank of Canada". */
  source: string;
  /** The day the source published it, YYYY-MM-DD. */
  asOf: string;
};

/** Used until an admin saves a newer rate in Settings. */
export const DEFAULT_EXCHANGE_RATE: ExchangeRate = {
  usdToCad: "1.4371",
  source: "Bank of Canada",
  asOf: "2026-12-11",
};

const SCALE = BigInt(1_000_000);
const TWO = BigInt(2);

/** "1.4371" → 1437100n. Null unless it's a believable rate with up to 6 decimals. */
export function parseRate(raw: string): bigint | null {
  const m = /^(\d{1,2})(?:\.(\d{1,6}))?$/.exec(raw.trim());
  if (!m) return null;
  const scaled = BigInt(m[1]) * SCALE + BigInt((m[2] ?? "").padEnd(6, "0"));
  // Far outside anything seen since 1950: almost certainly a typing mistake.
  return scaled >= SCALE / TWO && scaled <= BigInt(3) * SCALE ? scaled : null;
}

/**
 * Converts cents between USD and CAD, rounding half up to the nearest cent.
 * Whole-number arithmetic throughout, so there are no floating-point surprises.
 */
export function convertMinor(
  amountMinor: number,
  from: RatedCurrency,
  to: RatedCurrency,
  rate: Pick<ExchangeRate, "usdToCad">,
): number {
  if (from === to) return amountMinor;
  const r = parseRate(rate.usdToCad);
  if (r === null) throw new Error(`Invalid exchange rate ${rate.usdToCad}`);
  const [num, den] = from === "USD" ? [r, SCALE] : [SCALE, r];
  return Number((TWO * BigInt(amountMinor) * num + den) / (TWO * den));
}

/** The other currency a price can be shown in, or null for currencies we don't convert. */
export function otherCurrency(code: string): RatedCurrency | null {
  return code === "USD" ? "CAD" : code === "CAD" ? "USD" : null;
}
