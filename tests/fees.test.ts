import { describe, expect, it } from "vitest";
import {
  computeFee,
  formatPercent,
  listingValueMinor,
  validateFeeConfig,
  type FeeConfig,
} from "@/lib/fees";

const config: FeeConfig = {
  version: 3,
  percentBp: 200,
  currencyRules: {
    USD: { minMinor: 200, maxMinor: 2500 },
    JPY: { minMinor: 300, maxMinor: 3000 },
  },
};

describe("computeFee", () => {
  it("charges 2% of capacity × price (spec example: 10 kg × USD 15 = USD 3)", () => {
    const q = computeFee({ capacityKg: 10, pricePerKgMinor: 1500, currencyCode: "USD" }, config);
    expect(q).toMatchObject({
      available: true,
      listingValueMinor: 15000,
      percentFeeMinor: 300,
      feeMinor: 300,
      applied: "percent",
      configVersion: 3,
    });
  });

  it("raises small fees to the minimum", () => {
    const q = computeFee({ capacityKg: 1, pricePerKgMinor: 500, currencyCode: "USD" }, config);
    expect(q).toMatchObject({ percentFeeMinor: 10, feeMinor: 200, applied: "minimum" });
  });

  it("caps large fees at the maximum", () => {
    const q = computeFee({ capacityKg: 50, pricePerKgMinor: 4000, currencyCode: "USD" }, config);
    expect(q).toMatchObject({ percentFeeMinor: 4000, feeMinor: 2500, applied: "maximum" });
  });

  it("handles half kilos and rounds half up to the nearest cent, once", () => {
    // 12.5 kg × 19.99 = 249.875 → value 249.88; 2% = 4.9975 → 5.00
    const q = computeFee({ capacityKg: 12.5, pricePerKgMinor: 1999, currencyCode: "USD" }, config);
    expect(q).toMatchObject({ listingValueMinor: 24988, percentFeeMinor: 500, feeMinor: 500 });
    expect(listingValueMinor(0.5, 1)).toBe(1); // 0.5 cent rounds up
  });

  it("works for zero-decimal currencies", () => {
    const q = computeFee({ capacityKg: 10, pricePerKgMinor: 1500, currencyCode: "JPY" }, config);
    expect(q).toMatchObject({ listingValueMinor: 15000, feeMinor: 300, applied: "percent" });
  });

  it("refuses currencies without a fee rule instead of guessing an exchange rate", () => {
    const q = computeFee({ capacityKg: 10, pricePerKgMinor: 1500, currencyCode: "GBP" }, config);
    expect(q).toEqual({ available: false, currencyCode: "GBP", reason: "currency_not_supported" });
  });

  it("follows the configured percent", () => {
    const q = computeFee(
      { capacityKg: 10, pricePerKgMinor: 10000, currencyCode: "USD" },
      { ...config, percentBp: 150 },
    );
    expect(q).toMatchObject({ percentFeeMinor: 1500, feeMinor: 1500 });
  });
});

describe("fee config helpers", () => {
  it("formats percentages", () => {
    expect(formatPercent(200)).toBe("2%");
    expect(formatPercent(250)).toBe("2.5%");
    expect(formatPercent(125)).toBe("1.25%");
  });

  it("validates configurations", () => {
    expect(validateFeeConfig({ percentBp: 200, currencyRules: config.currencyRules })).toEqual([]);
    expect(validateFeeConfig({ percentBp: -1, currencyRules: {} })).toHaveLength(1);
    expect(
      validateFeeConfig({
        percentBp: 200,
        currencyRules: { USD: { minMinor: 500, maxMinor: 100 } },
      }),
    ).toEqual(["USD: maximum fee must be at least the minimum."]);
    expect(
      validateFeeConfig({ percentBp: 200, currencyRules: { usd: { minMinor: 0, maxMinor: 100 } } }),
    ).toHaveLength(2);
  });
});
