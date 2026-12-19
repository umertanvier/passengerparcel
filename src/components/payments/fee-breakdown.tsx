import { formatPercent, listingValueMinor, type FeeQuote } from "@/lib/fees";
import { formatMoney } from "@/lib/listing-rules";
import { cn } from "@/lib/utils";

/**
 * The transparent fee breakdown (spec acceptance 4): capacity × price, the
 * percentage, any minimum/maximum applied, and the amount to pay. Used for the
 * live preview on the listing form, the pay page and receipts.
 */
export function FeeBreakdown({
  quote,
  capacityKg,
  pricePerKgMinor,
  minorUnits,
  className,
  totalLabel = "Listing fee",
}: {
  quote: Extract<FeeQuote, { available: true }>;
  capacityKg: number;
  pricePerKgMinor: number;
  minorUnits: number;
  className?: string;
  totalLabel?: string;
}) {
  const money = (minor: number) => formatMoney(minor, quote.currencyCode, minorUnits);
  return (
    <dl className={cn("space-y-2 text-sm", className)}>
      <Row
        label={`Listing value (${capacityKg} kg × ${money(pricePerKgMinor)})`}
        value={money(quote.listingValueMinor)}
      />
      <Row
        label={`${formatPercent(quote.percentBp)} of listing value`}
        value={money(quote.percentFeeMinor)}
      />
      {quote.applied === "minimum" && (
        <Row label="Minimum listing fee applies" value={money(quote.rule.minMinor)} muted />
      )}
      {quote.applied === "maximum" && (
        <Row label="Maximum listing fee applies" value={money(quote.rule.maxMinor)} muted />
      )}
      <div className="flex items-baseline justify-between gap-4 border-t pt-2 text-base">
        <dt className="font-semibold text-navy">{totalLabel}</dt>
        <dd className="font-display font-bold text-navy">{money(quote.feeMinor)}</dd>
      </div>
    </dl>
  );
}

/**
 * The breakdown during the free launch period: the listing value, a listing
 * fee of zero and a total of zero. Works for any currency, including ones a
 * fee can't be paid in yet.
 */
export function FreeFeeBreakdown({
  capacityKg,
  pricePerKgMinor,
  currencyCode,
  minorUnits,
  usualFeeMinor,
  className,
}: {
  capacityKg: number;
  pricePerKgMinor: number;
  currencyCode: string;
  minorUnits: number;
  /** The fee that would normally apply, if this currency has a fee rule. */
  usualFeeMinor?: number | null;
  className?: string;
}) {
  const money = (minor: number) => formatMoney(minor, currencyCode, minorUnits);
  return (
    <dl className={cn("space-y-2 text-sm", className)}>
      <Row
        label={`Listing value (${capacityKg} kg × ${money(pricePerKgMinor)})`}
        value={money(listingValueMinor(capacityKg, pricePerKgMinor))}
      />
      <Row
        label={
          usualFeeMinor
            ? `Listing fee (usually ${money(usualFeeMinor)}, free during our launch period)`
            : "Listing fee (free during our launch period)"
        }
        value={money(0)}
      />
      <div className="flex items-baseline justify-between gap-4 border-t pt-2 text-base">
        <dt className="font-semibold text-navy">You pay</dt>
        <dd className="font-display font-bold text-emerald-700">{money(0)}</dd>
      </div>
    </dl>
  );
}

function Row({ label, value, muted }: { label: string; value: string; muted?: boolean }) {
  return (
    <div className="flex items-baseline justify-between gap-4">
      <dt className={cn("min-w-0", muted ? "text-amber-900" : "text-muted-foreground")}>{label}</dt>
      <dd className="shrink-0 tabular-nums">{value}</dd>
    </div>
  );
}
