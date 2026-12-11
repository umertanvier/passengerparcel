/**
 * Listing fee calculation (PLAN.md decisions 2, 2a, 2b). Pure functions, shared
 * by the live preview in the browser and the server that charges the fee.
 *
 *   listing value = capacity (kg) × price per kg
 *   fee           = listing value × percent, then raised to the minimum or
 *                   capped at the maximum for that currency
 *
 * Nothing here is hard-coded: the percent and the per-currency minimum and
 * maximum come from the versioned `fee_configuration` table. Fees are charged
 * in the listing's own currency, so no exchange rates are involved. A currency
 * without a rule can't be paid in (yet).
 */

/** Minimum and maximum fee in minor units (e.g. cents) of one currency. */
export type FeeRule = { minMinor: number; maxMinor: number };

export type FeeConfig = {
  version: number;
  /** Percent of the listing value, in basis points: 200 = 2%. */
  percentBp: number;
  currencyRules: Record<string, FeeRule>;
};

export type FeeQuote =
  | {
      available: true;
      currencyCode: string;
      listingValueMinor: number;
      percentBp: number;
      /** Fee before the minimum/maximum is applied. */
      percentFeeMinor: number;
      /** What the publisher pays. */
      feeMinor: number;
      applied: "percent" | "minimum" | "maximum";
      rule: FeeRule;
      configVersion: number;
    }
  | { available: false; currencyCode: string; reason: "currency_not_supported" };

/** Capacity is stored with one decimal place (e.g. 12.5 kg). */
export function capacityTenths(capacityKg: number): number {
  return Math.round(capacityKg * 10);
}

/** Integer division rounding half up (amounts are never negative). */
function divRound(numerator: number, denominator: number) {
  return Math.floor((2 * numerator + denominator) / (2 * denominator));
}

export function listingValueMinor(capacityKg: number, pricePerKgMinor: number): number {
  return divRound(capacityTenths(capacityKg) * pricePerKgMinor, 10);
}

export function computeFee(
  input: { capacityKg: number; pricePerKgMinor: number; currencyCode: string },
  config: FeeConfig,
): FeeQuote {
  const rule = config.currencyRules[input.currencyCode];
  if (!rule) {
    return { available: false, currencyCode: input.currencyCode, reason: "currency_not_supported" };
  }
  const value = listingValueMinor(input.capacityKg, input.pricePerKgMinor);
  // capacity tenths × price × bp / (10 × 10 000): one rounding step, so the
  // fee doesn't depend on how the value was rounded.
  const percentFeeMinor = divRound(
    capacityTenths(input.capacityKg) * input.pricePerKgMinor * config.percentBp,
    100_000,
  );
  let feeMinor = percentFeeMinor;
  let applied: "percent" | "minimum" | "maximum" = "percent";
  if (feeMinor < rule.minMinor) {
    feeMinor = rule.minMinor;
    applied = "minimum";
  } else if (feeMinor > rule.maxMinor) {
    feeMinor = rule.maxMinor;
    applied = "maximum";
  }
  return {
    available: true,
    currencyCode: input.currencyCode,
    listingValueMinor: value,
    percentBp: config.percentBp,
    percentFeeMinor,
    feeMinor,
    applied,
    rule,
    configVersion: config.version,
  };
}

/** 200 → "2%", 250 → "2.5%". */
export function formatPercent(bp: number): string {
  return `${Number((bp / 100).toFixed(2))}%`;
}

/** Checks a configuration before it is saved. Returns problems, or an empty list. */
export function validateFeeConfig(config: Omit<FeeConfig, "version">): string[] {
  const problems: string[] = [];
  if (!Number.isInteger(config.percentBp) || config.percentBp < 0 || config.percentBp > 5000) {
    problems.push("Percent must be between 0% and 50%.");
  }
  for (const [code, rule] of Object.entries(config.currencyRules)) {
    if (!/^[A-Z]{3}$/.test(code)) problems.push(`${code}: not a currency code.`);
    if (!Number.isSafeInteger(rule.minMinor) || rule.minMinor <= 0) {
      problems.push(`${code}: minimum fee must be above zero.`);
    }
    if (!Number.isSafeInteger(rule.maxMinor) || rule.maxMinor < rule.minMinor) {
      problems.push(`${code}: maximum fee must be at least the minimum.`);
    }
  }
  return problems;
}
