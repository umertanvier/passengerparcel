import { io } from "next/cache";
import { Panel, PanelBand, PanelSum } from "@/components/legal/terms-panels";
import { getDb } from "@/db";
import { isSupportedCurrency, SUPPORTED_CURRENCIES } from "@/lib/currency";
import { computeFee, formatPercent } from "@/lib/fees";
import {
  formatTrialDate,
  trialDays,
  trialEndLabel,
  trialLastDayLabel,
  trialPhase,
} from "@/lib/launch-offer";
import { formatMoney } from "@/lib/listing-rules";
import { getPaymentProvider } from "@/server/payments";
import { getActiveFeeConfig } from "@/server/payments/fee-config";
import { getLaunchTrial } from "@/server/payments/pricing-settings";
import { LAUNCH_OFFER_TEXT } from "@/lib/launch-offer";

const NAMES = { USD: "US dollars", CAD: "Canadian dollars", GBP: "British pounds" } as const;
const EXAMPLE = { capacityKg: 20, pricePerKgMinor: 4000 };

/** The fee rules in force right now, from the same settings the checkout uses. */
export async function CurrentFees() {
  await io();
  const config = await getActiveFeeConfig(getDb());
  if (!config) return <p>There is no listing fee at the moment.</p>;
  const codes = SUPPORTED_CURRENCIES.filter((c) => config.currencyRules[c]);
  const percent = formatPercent(config.percentBp);
  const example = computeFee({ ...EXAMPLE, currencyCode: codes[0] ?? "USD" }, config);
  const money = (minor: number, code: string) => formatMoney(minor, code, 2);

  return (
    <>
      <Panel statement={`${percent} of the listing value, within the limits for your currency.`}>
        {example.available && isSupportedCurrency(example.currencyCode) && (
          <PanelSum
            caption={`Example: ${EXAMPLE.capacityKg} kg offered at ${money(EXAMPLE.pricePerKgMinor, example.currencyCode)} per kg`}
            value={money(example.listingValueMinor, example.currencyCode)}
            percent={percent}
            fee={money(example.feeMinor, example.currencyCode)}
          />
        )}
      </Panel>
      <div className="overflow-x-auto">
        <table className="w-full max-w-[40rem] text-left">
          <caption className="sr-only">Smallest and largest listing fee in each currency</caption>
          <thead>
            <tr className="border-b-2 border-navy/20 text-navy [&_th]:py-3 [&_th]:pr-4 [&_th]:font-semibold">
              <th scope="col">Listing priced in</th>
              <th scope="col">Minimum fee</th>
              <th scope="col">Maximum fee</th>
            </tr>
          </thead>
          <tbody>
            {codes.map((c) => (
              <tr key={c} className="border-b border-navy/12 [&>*]:py-3 [&>*]:pr-4">
                <th scope="row" className="font-semibold text-navy">
                  {NAMES[c]}
                </th>
                <td className="tabular-nums">{money(config.currencyRules[c].minMinor, c)}</td>
                <td className="tabular-nums">{money(config.currencyRules[c].maxMinor, c)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}

/** The launch offer, and whether it's running. With no end date, no date is shown. */
export async function TrialStatus() {
  await io();
  const trial = await getLaunchTrial(getDb());
  const phase = trialPhase(trial, new Date());
  if (phase === "off") {
    return <p>There is no free launch period at the moment. The listing fee applies.</p>;
  }
  const days = trialDays(trial);
  if (days === null) {
    return (
      <Panel statement={LAUNCH_OFFER_TEXT}>
        <PanelBand title="How long it lasts">
          There is no end date. If we decide to introduce the listing fee, we will say so on this
          page before it applies. Listings published free stay free.
        </PanelBand>
      </Panel>
    );
  }
  return (
    <Panel
      statement={
        phase === "ended"
          ? "The free trial has ended. The listing fee now applies."
          : `Publishing is free for ${days} ${days === 1 ? "day" : "days"}, from ${formatTrialDate(trial.startDate)} to the end of ${trialLastDayLabel(trial)}.`
      }
    >
      <PanelBand title={phase === "ended" ? "When it ended" : "When it expires"}>
        The trial {phase === "ended" ? "expired" : "expires"} on {trialEndLabel(trial)}. Listings
        published from that moment on need the listing fee.
      </PanelBand>
    </Panel>
  );
}

/** Says plainly when no fee can be taken. */
export async function PaymentsOpen() {
  await io();
  if (getPaymentProvider()) return null;
  return (
    <p className="border-l-4 border-sky bg-sky-mist px-5 py-4 text-navy">
      <strong>We are not taking payments at the moment.</strong> When a fee applies, you can save a
      listing but not publish it until payments open. You will not be charged in the meantime.
    </p>
  );
}
