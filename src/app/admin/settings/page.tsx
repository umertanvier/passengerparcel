import type { Metadata } from "next";
import { Suspense } from "react";
import { io } from "next/cache";
import { PageSkeleton } from "@/components/dashboard/page-skeleton";
import { ActionForm, fieldClass } from "@/components/admin/action-form";
import { RuleControls } from "@/components/admin/rule-controls";
import { Empty, PageHeader, Pill, Section, dateOnly } from "@/components/admin/ui";
import { getDb } from "@/db";
import { formatPercent } from "@/lib/fees";
import { convertMinor, isSupportedCurrency } from "@/lib/currency";
import {
  formatTrialDate,
  TRIAL_TIME_ZONES,
  trialDays,
  trialEndLabel,
  trialLastDayLabel,
  trialPhase,
} from "@/lib/launch-offer";
import { formatMoney, fromMinorUnits } from "@/lib/listing-rules";
import { describeFlag, RISK_RULE_LABELS, type RiskRuleKind } from "@/lib/risk-rules";
import { requireStaff } from "@/server/admin/guard";
import { listCountriesForAdmin, listCurrencies, listRouteRules } from "@/server/admin/settings";
import { listRiskRules } from "@/server/moderation/service";
import { getPaymentProvider } from "@/server/payments";
import { getActiveFeeConfig } from "@/server/payments/fee-config";
import { getExchangeRate, getLaunchTrial } from "@/server/payments/pricing-settings";
import {
  createRiskRuleAction,
  setCountryAction,
  setRouteAction,
  updateFeesAction,
  updateRateAction,
  updateTrialAction,
} from "../actions";

export const metadata: Metadata = { title: "Settings" };

export default function SettingsPage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Settings />
    </Suspense>
  );
}

const RULE_HELP: Record<RiskRuleKind, string> = {
  keyword: "A word or phrase in the description, route notes or airline, e.g. cash",
  route: "Countries as FROM-TO, e.g. GB-NG, or GB-* for any destination",
  new_account: "days:kg, e.g. 7:20 = account under 7 days old listing 20 kg or more",
};

async function Settings() {
  await requireStaff("/admin/settings", "settings:manage");
  await io();
  const db = getDb();
  const [rules, countries, routes, fees, currencies, trial, rate] = await Promise.all([
    listRiskRules(db),
    listCountriesForAdmin(db, new Date()),
    listRouteRules(db),
    getActiveFeeConfig(db),
    listCurrencies(db),
    getLaunchTrial(db),
    getExchangeRate(db),
  ]);
  const phase = trialPhase(trial, new Date());
  const paymentsOpen = getPaymentProvider() !== null;
  const usdRule = fees?.currencyRules.USD;
  const enabled = countries.filter((c) => c.listingsEnabled);
  const disabled = countries.filter((c) => !c.listingsEnabled);
  const names = new Map(countries.map((c) => [c.code, c.name]));
  const units = new Map(currencies.map((c) => [c.code.trim(), c.minorUnits]));
  // USD first. Older rules may still name currencies that listings can't use now.
  const feeCodes = Object.keys(fees?.currencyRules ?? {})
    .filter(isSupportedCurrency)
    .sort()
    .reverse();

  return (
    <div className="space-y-12">
      <PageHeader
        title="Settings"
        description="Changes apply straight away and are recorded in the audit log with your note."
      />

      <Section
        title="Launch offer"
        description="While the offer runs, publishing a listing is free and no payment details are asked for. With no end date it runs until you change it, and the site never shows an end date. If you set one, the listing fee applies to anything published after it. Listings published free stay free."
      >
        <div className="space-y-3 rounded-2xl border bg-white p-4 text-sm text-navy">
          <p className="flex flex-wrap items-center gap-2">
            <Pill tone={phase === "active" ? "ok" : phase === "upcoming" ? "info" : "muted"}>
              {{ active: "Running", upcoming: "Not started", ended: "Ended", off: "Off" }[phase]}
            </Pill>
            <span>
              {trial.endDate
                ? `${trialDays(trial)} days: ${formatTrialDate(trial.startDate)} to ${trialLastDayLabel(trial)}`
                : `From ${formatTrialDate(trial.startDate)}, with no end date`}
            </span>
          </p>
          <p className="text-muted-foreground">
            {trial.endDate
              ? `Expires ${trialEndLabel(trial)}. Fees apply from that moment.`
              : "Free until you change this setting. No fee is taken."}
          </p>
          {!paymentsOpen && (
            <p className="rounded-xl border border-amber-300 bg-amber-50 p-3 text-amber-950">
              PayPal isn’t set up on this site, so no fee can be taken. Once the trial ends, people
              can save listings but not publish them until PayPal is connected or you extend the
              trial.
            </p>
          )}
        </div>
        <ActionForm
          label="Change trial"
          reasonLabel="Note (kept in the audit log)"
          action={updateTrialAction}
        >
          <label className="flex items-center gap-2 text-sm text-navy">
            <input type="checkbox" name="enabled" defaultChecked={trial.enabled} /> Offer the free
            trial
          </label>
          <div className="grid grid-cols-2 gap-2">
            <label className="space-y-1 text-xs font-medium text-navy">
              First free day
              <input
                type="date"
                name="startDate"
                required
                defaultValue={trial.startDate}
                className={fieldClass}
              />
            </label>
            <label className="space-y-1 text-xs font-medium text-navy">
              Expires at 00:00 on (leave empty for no end date)
              <input
                type="date"
                name="endDate"
                defaultValue={trial.endDate ?? ""}
                className={fieldClass}
              />
            </label>
          </div>
          <label className="block space-y-1 text-xs font-medium text-navy">
            Time zone
            <select name="timeZone" defaultValue={trial.timeZone} className={fieldClass}>
              {TRIAL_TIME_ZONES.map((z) => (
                <option key={z.id} value={z.id}>
                  {z.label}
                </option>
              ))}
            </select>
          </label>
        </ActionForm>
      </Section>

      <Section
        title="Risk rules"
        description="A paid listing that matches any rule that’s on waits for review instead of going live. Rules apply to listings paid after the change."
      >
        {rules.length === 0 ? (
          <Empty>No rules: every paid listing goes live straight away.</Empty>
        ) : (
          <ul className="divide-y rounded-2xl border bg-white">
            {rules.map((r) => (
              <li key={r.id} className="flex flex-wrap items-center justify-between gap-3 p-3">
                <div className="min-w-0">
                  <p className="text-sm font-medium text-navy">
                    {describeFlag(`${r.kind}:${r.value}`)}{" "}
                    <span className="font-normal text-muted-foreground">
                      · {RISK_RULE_LABELS[r.kind]}
                    </span>
                  </p>
                  {r.note && <p className="text-xs text-muted-foreground">{r.note}</p>}
                </div>
                <div className="flex items-center gap-2">
                  {!r.enabled && <Pill>Off</Pill>}
                  <RuleControls id={r.id} enabled={r.enabled} />
                </div>
              </li>
            ))}
          </ul>
        )}
        <ActionForm
          label="Add a rule"
          reason="none"
          variant="default"
          action={createRiskRuleAction}
        >
          <div className="space-y-1">
            <label htmlFor="rule-kind" className="text-xs font-medium text-navy">
              Type
            </label>
            <select id="rule-kind" name="kind" className={fieldClass} defaultValue="keyword">
              {(Object.keys(RISK_RULE_LABELS) as RiskRuleKind[]).map((k) => (
                <option key={k} value={k}>
                  {RISK_RULE_LABELS[k]}
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-1">
            <label htmlFor="rule-value" className="text-xs font-medium text-navy">
              Rule
            </label>
            <input id="rule-value" name="value" required maxLength={60} className={fieldClass} />
            <ul className="space-y-0.5 text-xs text-muted-foreground">
              {Object.entries(RULE_HELP).map(([k, v]) => (
                <li key={k}>
                  <span className="font-medium">{RISK_RULE_LABELS[k as RiskRuleKind]}:</span> {v}
                </li>
              ))}
            </ul>
          </div>
          <div className="space-y-1">
            <label htmlFor="rule-note" className="text-xs font-medium text-navy">
              Why (optional)
            </label>
            <input id="rule-note" name="note" maxLength={200} className={fieldClass} />
          </div>
        </ActionForm>
      </Section>

      <Section
        title="Fees"
        description={
          fees
            ? `Version ${fees.version}: ${formatPercent(fees.percentBp)} of the listing value, within a minimum and maximum per currency. Saving creates a new version; past payments keep the version they were charged under.`
            : "No fee rules yet."
        }
      >
        {fees && (
          <div className="overflow-x-auto rounded-2xl border bg-white">
            <table className="w-full text-sm">
              <thead className="border-b text-left text-muted-foreground">
                <tr>
                  <th className="p-3 font-medium">Currency</th>
                  <th className="p-3 text-right font-medium">Minimum fee</th>
                  <th className="p-3 text-right font-medium">Maximum fee</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {feeCodes.map((code) => (
                  <tr key={code}>
                    <td className="p-3 text-navy">{code}</td>
                    <td className="p-3 text-right tabular-nums">
                      {fromMinorUnits(fees.currencyRules[code].minMinor, units.get(code) ?? 2)}
                    </td>
                    <td className="p-3 text-right tabular-nums">
                      {fromMinorUnits(fees.currencyRules[code].maxMinor, units.get(code) ?? 2)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <ActionForm
          label="Change fees"
          reasonLabel="Note (kept with the fee version and in the audit log)"
          description={`Fees are charged in the listing’s own currency. Set the limits for each one yourself: they don’t follow the exchange rate.${usdRule ? ` For reference, ${formatMoney(usdRule.minMinor, "USD", 2)} to ${formatMoney(usdRule.maxMinor, "USD", 2)} is about ${formatMoney(convertMinor(usdRule.minMinor, "USD", "CAD", rate), "CAD", 2)} to ${formatMoney(convertMinor(usdRule.maxMinor, "USD", "CAD", rate), "CAD", 2)}.` : ""}`}
          action={updateFeesAction}
        >
          <div className="space-y-1">
            <label htmlFor="fee-percent" className="text-xs font-medium text-navy">
              Percent of listing value
            </label>
            <input
              id="fee-percent"
              name="percent"
              inputMode="decimal"
              required
              defaultValue={fees ? String(fees.percentBp / 100) : "2"}
              className={fieldClass}
            />
          </div>
          <div className="max-h-72 space-y-2 overflow-y-auto">
            {currencies.map(({ code, minorUnits }) => {
              const rule = fees?.currencyRules[code];
              return (
                <fieldset key={code} className="grid grid-cols-[3.5rem_1fr_1fr] items-center gap-2">
                  <legend className="sr-only">{code}</legend>
                  <span className="text-sm font-medium text-navy">{code}</span>
                  <input
                    name={`min:${code}`}
                    aria-label={`${code} minimum`}
                    placeholder="Minimum"
                    inputMode="decimal"
                    defaultValue={rule && fromMinorUnits(rule.minMinor, minorUnits)}
                    className={fieldClass}
                  />
                  <input
                    name={`max:${code}`}
                    aria-label={`${code} maximum`}
                    placeholder="Maximum"
                    inputMode="decimal"
                    defaultValue={rule && fromMinorUnits(rule.maxMinor, minorUnits)}
                    className={fieldClass}
                  />
                </fieldset>
              );
            })}
          </div>
        </ActionForm>
      </Section>

      <Section
        title="Exchange rate"
        description="Used only for figures marked as approximate, such as a listing’s price in the other currency. Listings, fees and payments always keep their own currency and amount."
      >
        <p className="rounded-2xl border bg-white p-4 text-sm text-navy">
          US$1 = CA${rate.usdToCad}{" "}
          <span className="text-muted-foreground">
            · {rate.source}, {formatTrialDate(rate.asOf)}
          </span>
        </p>
        <ActionForm
          label="Change rate"
          reasonLabel="Note (kept in the audit log)"
          action={updateRateAction}
        >
          <label className="block space-y-1 text-xs font-medium text-navy">
            Canadian dollars for one US dollar
            <input
              name="usdToCad"
              inputMode="decimal"
              required
              defaultValue={rate.usdToCad}
              className={fieldClass}
            />
          </label>
          <div className="grid grid-cols-2 gap-2">
            <label className="space-y-1 text-xs font-medium text-navy">
              Source
              <input name="source" required defaultValue={rate.source} className={fieldClass} />
            </label>
            <label className="space-y-1 text-xs font-medium text-navy">
              Rate published on
              <input
                type="date"
                name="asOf"
                required
                defaultValue={rate.asOf}
                className={fieldClass}
              />
            </label>
          </div>
        </ActionForm>
      </Section>

      <Section
        title={`Countries open for listings (${enabled.length})`}
        description="A listing’s origin and destination must both be open (unless a route rule below says otherwise). Turning a country off stops new listings; live ones stay until removed."
      >
        {enabled.length === 0 ? (
          <Empty>No countries are open, so nobody can post a listing.</Empty>
        ) : (
          <ul className="divide-y rounded-2xl border bg-white">
            {enabled.map((c) => (
              <li key={c.code} className="flex flex-wrap items-start justify-between gap-3 p-3">
                <div className="min-w-0 text-sm">
                  <p className="font-medium text-navy">
                    {c.name} <span className="text-muted-foreground">({c.code})</span>
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {c.liveListings} live listings
                    {c.reviewedAt &&
                      ` · reviewed ${dateOnly.format(c.reviewedAt)} by ${c.reviewedBy}`}
                    {c.reviewNote && ` · ${c.reviewNote}`}
                  </p>
                </div>
                <ActionForm
                  label="Close"
                  variant="destructive"
                  reasonLabel="Review note (kept in the audit log)"
                  description={`No new listings to or from ${c.name}.`}
                  action={setCountryAction.bind(null, c.code, false)}
                />
              </li>
            ))}
          </ul>
        )}
        <ActionForm
          label="Open a country"
          reasonLabel="Review note, e.g. the legal review it’s based on"
          description="Only open a country after checking customs and airline rules for carrying goods for others."
          action={setCountryAction.bind(null, "", true)}
        >
          <div className="space-y-1">
            <label htmlFor="open-country" className="text-xs font-medium text-navy">
              Country
            </label>
            <select id="open-country" name="code" required className={fieldClass} defaultValue="">
              <option value="" disabled>
                Choose a country
              </option>
              {disabled.map((c) => (
                <option key={c.code} value={c.code}>
                  {c.name} ({c.code})
                </option>
              ))}
            </select>
          </div>
        </ActionForm>
      </Section>

      <Section
        title={`Route rules (${routes.length})`}
        description="Exceptions for one direction between two countries: close a route between open countries, or open one when a country is closed."
      >
        {routes.length === 0 ? (
          <Empty>No route rules. Country settings decide every route.</Empty>
        ) : (
          <ul className="divide-y rounded-2xl border bg-white text-sm">
            {routes.map((r) => (
              <li key={r.id} className="flex flex-wrap items-center justify-between gap-2 p-3">
                <span className="text-navy">
                  {names.get(r.originCountry) ?? r.originCountry} →{" "}
                  {names.get(r.destinationCountry) ?? r.destinationCountry}
                  {r.reviewNote && (
                    <span className="block text-xs text-muted-foreground">{r.reviewNote}</span>
                  )}
                </span>
                <Pill tone={r.status === "enabled" ? "ok" : "danger"}>
                  {r.status === "enabled" ? "Open" : "Closed"}
                </Pill>
              </li>
            ))}
          </ul>
        )}
        <ActionForm
          label="Set a route rule"
          reasonLabel="Review note (kept in the audit log)"
          action={setRouteAction}
        >
          <div className="grid grid-cols-2 gap-2">
            <div className="space-y-1">
              <label htmlFor="route-from" className="text-xs font-medium text-navy">
                From
              </label>
              <select id="route-from" name="origin" required className={fieldClass} defaultValue="">
                <option value="" disabled>
                  Country
                </option>
                {countries.map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1">
              <label htmlFor="route-to" className="text-xs font-medium text-navy">
                To
              </label>
              <select
                id="route-to"
                name="destination"
                required
                className={fieldClass}
                defaultValue=""
              >
                <option value="" disabled>
                  Country
                </option>
                {countries.map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div className="space-y-1">
            <label htmlFor="route-status" className="text-xs font-medium text-navy">
              Rule
            </label>
            <select id="route-status" name="status" className={fieldClass} defaultValue="disabled">
              <option value="disabled">Close this route</option>
              <option value="enabled">Open this route</option>
              <option value="clear">Remove the rule (country settings apply)</option>
            </select>
          </div>
        </ActionForm>
      </Section>
    </div>
  );
}
