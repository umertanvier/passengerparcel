/**
 * Risk rules (PLAN.md decision 9): a paid listing is published straight away
 * unless it matches an enabled rule, in which case a person reviews it first.
 * Pure functions, so the rules are easy to test and to explain.
 *
 *   keyword      "cash"           word or phrase in the description, route notes or airline
 *   route        "GB-NG"          origin-destination; "*" matches any country ("GB-*", "*-NG")
 *   new_account  "7:20"           account younger than 7 days listing 20 kg or more
 */
export type RiskRuleKind = "keyword" | "route" | "new_account";
export type RiskRuleLike = { kind: RiskRuleKind; value: string; enabled: boolean };

export type RiskInput = {
  /** Description, route notes and airline, joined. */
  text: string;
  originCountry: string;
  destinationCountry: string;
  accountCreatedAt: Date;
  capacityKg: number;
  now: Date;
};

export const RISK_RULE_LABELS: Record<RiskRuleKind, string> = {
  keyword: "Keyword or phrase",
  route: "Route",
  new_account: "New account with a lot of space",
};

/** Lower case, accents removed, so "Cásh" matches "cash". */
function normalise(text: string) {
  return text.normalize("NFKD").replace(/[̀-ͯ]/g, "").toLowerCase();
}

function escapeRegex(s: string) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** Checks a rule before it is saved. Returns a problem, or null if it's fine. */
export function validateRiskRule(kind: RiskRuleKind, raw: string): string | null {
  const value = raw.trim();
  if (kind === "keyword") {
    if (value.length < 2 || value.length > 60) return "Use a word or phrase of 2–60 characters.";
    return null;
  }
  if (kind === "route") {
    const m = /^([A-Za-z]{2}|\*)-([A-Za-z]{2}|\*)$/.exec(value);
    if (!m) return "Use two country codes like GB-NG. Use * for any country, e.g. GB-*.";
    if (m[1] === "*" && m[2] === "*") return "At least one side must be a country.";
    return null;
  }
  const m = /^(\d{1,3}):(\d{1,3}(\.\d)?)$/.exec(value);
  if (!m || Number(m[1]) < 1 || Number(m[2]) <= 0) {
    return "Use days:kg, e.g. 7:20 for accounts under 7 days old listing 20 kg or more.";
  }
  return null;
}

/** Normalises a valid rule value for storage (e.g. route codes upper case). */
export function cleanRiskRuleValue(kind: RiskRuleKind, raw: string) {
  const value = raw.trim();
  if (kind === "route") return value.toUpperCase();
  if (kind === "keyword") return normalise(value).replace(/\s+/g, " ");
  return value;
}

/** Returns the matched rules as flags, e.g. ["keyword:cash", "route:GB-NG"]. Empty = no risk. */
export function evaluateRisk(rules: RiskRuleLike[], input: RiskInput): string[] {
  const text = normalise(input.text);
  const flags: string[] = [];
  for (const rule of rules) {
    if (!rule.enabled || validateRiskRule(rule.kind, rule.value)) continue;
    const value = cleanRiskRuleValue(rule.kind, rule.value);
    if (rule.kind === "keyword") {
      const pattern = new RegExp(
        `(^|[^a-z0-9])${escapeRegex(value).replace(/ /g, "\\s+")}($|[^a-z0-9])`,
      );
      if (pattern.test(text)) flags.push(`keyword:${value}`);
    } else if (rule.kind === "route") {
      const [from, to] = value.split("-");
      if (
        (from === "*" || from === input.originCountry) &&
        (to === "*" || to === input.destinationCountry)
      ) {
        flags.push(`route:${value}`);
      }
    } else {
      const [days, kg] = value.split(":").map(Number);
      const ageDays = (input.now.getTime() - input.accountCreatedAt.getTime()) / 86_400_000;
      if (ageDays < days && input.capacityKg >= kg) flags.push(`new_account:${value}`);
    }
  }
  return [...new Set(flags)];
}

/** Human-readable flag for the moderation queue. */
export function describeFlag(flag: string) {
  const [kind, ...rest] = flag.split(":");
  const value = rest.join(":");
  if (kind === "keyword") return `Contains “${value}”`;
  if (kind === "route") return `Route rule ${value}`;
  if (kind === "new_account") {
    const [days, kg] = value.split(":");
    return `Account under ${days} days old, ${kg}+ kg`;
  }
  return flag;
}
