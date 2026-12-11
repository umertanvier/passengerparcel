import type { Metadata } from "next";
import { Suspense } from "react";
import { io } from "next/cache";
import { PageSkeleton } from "@/components/dashboard/page-skeleton";
import { ActionForm, fieldClass } from "@/components/admin/action-form";
import { RuleControls } from "@/components/admin/rule-controls";
import { Empty, PageHeader, Pill, Section, dateOnly } from "@/components/admin/ui";
import { getDb } from "@/db";
import { formatPercent } from "@/lib/fees";
import { fromMinorUnits } from "@/lib/listing-rules";
import { describeFlag, RISK_RULE_LABELS, type RiskRuleKind } from "@/lib/risk-rules";
import { requireStaff } from "@/server/admin/guard";
import { listCountriesForAdmin, listCurrencies, listRouteRules } from "@/server/admin/settings";
import { listRiskRules } from "@/server/moderation/service";
import { getActiveFeeConfig } from "@/server/payments/fee-config";
import {
  createRiskRuleAction,
  setCountryAction,
  setRouteAction,
  updateFeesAction,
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
  const [rules, countries, routes, fees, currencies] = await Promise.all([
    listRiskRules(db),
    listCountriesForAdmin(db, new Date()),
    listRouteRules(db),
    getActiveFeeConfig(db),
    listCurrencies(db),
  ]);
  const enabled = countries.filter((c) => c.listingsEnabled);
  const disabled = countries.filter((c) => !c.listingsEnabled);
  const names = new Map(countries.map((c) => [c.code, c.name]));
  const units = new Map(currencies.map((c) => [c.code.trim(), c.minorUnits]));
  const feeCodes = Object.keys(fees?.currencyRules ?? {}).sort();

  return (
    <div className="space-y-12">
      <PageHeader
        title="Settings"
        description="Changes apply straight away and are recorded in the audit log with your note."
      />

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
          description="Listings can only be priced in currencies listed here. Clear both amounts to remove a currency."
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
            {feeCodes.map((code) => (
              <fieldset key={code} className="grid grid-cols-[3.5rem_1fr_1fr] items-center gap-2">
                <legend className="sr-only">{code}</legend>
                <span className="text-sm font-medium text-navy">{code}</span>
                <input
                  name={`min:${code}`}
                  aria-label={`${code} minimum`}
                  inputMode="decimal"
                  defaultValue={fromMinorUnits(
                    fees!.currencyRules[code].minMinor,
                    units.get(code) ?? 2,
                  )}
                  className={fieldClass}
                />
                <input
                  name={`max:${code}`}
                  aria-label={`${code} maximum`}
                  inputMode="decimal"
                  defaultValue={fromMinorUnits(
                    fees!.currencyRules[code].maxMinor,
                    units.get(code) ?? 2,
                  )}
                  className={fieldClass}
                />
              </fieldset>
            ))}
          </div>
          <fieldset className="grid grid-cols-[1fr_1fr_1fr] items-center gap-2">
            <legend className="mb-1 text-xs font-medium text-navy">
              Add a currency (optional)
            </legend>
            <select
              name="add_code"
              aria-label="Currency to add"
              className={fieldClass}
              defaultValue=""
            >
              <option value="">—</option>
              {currencies
                .filter((c) => !feeCodes.includes(c.code.trim()))
                .map((c) => (
                  <option key={c.code} value={c.code.trim()}>
                    {c.code} · {c.name}
                  </option>
                ))}
            </select>
            <input
              name="add_min"
              aria-label="Minimum fee"
              placeholder="Min"
              inputMode="decimal"
              className={fieldClass}
            />
            <input
              name="add_max"
              aria-label="Maximum fee"
              placeholder="Max"
              inputMode="decimal"
              className={fieldClass}
            />
          </fieldset>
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
