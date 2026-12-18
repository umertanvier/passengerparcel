/**
 * Launch routes: country pairs with written guidance, so their pages are worth
 * visiting even before anyone lists space. To add one, add an entry here.
 *
 * Only link official sources, and don't state allowances, limits or duty
 * amounts: airlines and governments change them, and a wrong figure here could
 * cost a traveller money. Each link was checked when it was added.
 */

export type OfficialLink = { label: string; href: string; note: string };

/** What a traveller arriving in the country should check, from the country's own authority. */
export const ARRIVAL_CUSTOMS: Record<string, OfficialLink> = {
  PK: {
    label: "Federal Board of Revenue (Pakistan Customs)",
    href: "https://www.fbr.gov.pk/",
    note: "Pakistan’s baggage rules, what must be declared on arrival, and the limits on goods and currency.",
  },
  CA: {
    label: "Canada Border Services Agency: what to declare",
    href: "https://www.cbsa-asfc.gc.ca/travel-voyage/declare-eng.html",
    note: "What you must declare when you arrive in Canada, and the goods that are restricted or banned.",
  },
  GB: {
    label: "GOV.UK: bringing goods into the UK",
    href: "https://www.gov.uk/bringing-goods-into-uk-personal-use",
    note: "Allowances, what you must declare and what you can’t bring into the UK.",
  },
};

export type LaunchRoute = {
  from: string;
  to: string;
  /** One or two sentences on who uses this route. Plain facts, no figures. */
  intro: string;
};

export const LAUNCH_ROUTES: readonly LaunchRoute[] = [
  {
    from: "CA",
    to: "PK",
    intro:
      "Families and students travel between Canada and Pakistan all year, often with checked baggage they won’t fill. Here they list that space for people who want to send something with a traveller.",
  },
  {
    from: "PK",
    to: "CA",
    intro:
      "Travellers flying from Pakistan to Canada list the spare checked baggage on their ticket, for people who want something carried to Canada.",
  },
  {
    from: "GB",
    to: "PK",
    intro:
      "People flying from the United Kingdom to Pakistan list the baggage allowance they won’t use, for people who want to send something with a traveller.",
  },
  {
    from: "PK",
    to: "GB",
    intro:
      "Travellers flying from Pakistan to the United Kingdom list their spare checked baggage, for people who want something carried to the UK.",
  },
  {
    from: "AE",
    to: "PK",
    intro:
      "Many people fly between the United Arab Emirates and Pakistan. Travellers on this route list the checked baggage they won’t fill.",
  },
];

export function launchRoute(from: string, to: string) {
  return LAUNCH_ROUTES.find((r) => r.from === from && r.to === to) ?? null;
}
