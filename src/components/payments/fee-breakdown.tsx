import { formatPercent, type FeeQuote } from "@/lib/fees";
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

function Row({ label, value, muted }: { label: string; value: string; muted?: boolean }) {
  return (
    <div className="flex items-baseline justify-between gap-4">
      <dt className={cn("min-w-0", muted ? "text-amber-900" : "text-muted-foreground")}>{label}</dt>
      <dd className="shrink-0 tabular-nums">{value}</dd>
    </div>
  );
}
