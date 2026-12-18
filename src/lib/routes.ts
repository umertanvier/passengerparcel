/**
 * Route pages: one page per pair of countries, such as /routes/canada-to-pakistan.
 * Pure functions only.
 *
 * A route page exists when it is a launch route (it has written guidance, so
 * it is useful even with nothing listed) or when travellers have live listings
 * on it. Search engines only index a route that isn't a launch route once it
 * has enough listings to be worth a visit, so thin pages stay out of results.
 */

/** Live listings a route needs before search engines may index it, unless it's a launch route. */
export const INDEX_MIN_LISTINGS = 3;

export type RouteCountry = { code: string; name: string };

/** "United Kingdom" → "united-kingdom", "Côte d’Ivoire" → "cote-d-ivoire". */
export function countrySlug(name: string) {
  return name
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

export function routeSlug(from: RouteCountry, to: RouteCountry) {
  return `${countrySlug(from.name)}-to-${countrySlug(to.name)}`;
}

export function routePath(from: RouteCountry, to: RouteCountry) {
  return `/routes/${routeSlug(from, to)}`;
}

/**
 * Finds the two countries in a route slug. Country names can contain "to"
 * ("Timor-Leste", "Tokelau"), so every split on "-to-" is tried.
 */
export function parseRouteSlug<C extends RouteCountry>(
  slug: string,
  countries: readonly C[],
): { from: C; to: C } | null {
  if (!/^[a-z0-9-]{4,120}$/.test(slug)) return null;
  const bySlug = new Map(countries.map((c) => [countrySlug(c.name), c]));
  let at = slug.indexOf("-to-");
  while (at > 0) {
    const from = bySlug.get(slug.slice(0, at));
    const to = bySlug.get(slug.slice(at + 4));
    if (from && to && from.code !== to.code) return { from, to };
    at = slug.indexOf("-to-", at + 1);
  }
  return null;
}

export type RouteVisibility = "missing" | "noindex" | "index";

/** Whether a route page exists, and whether search engines may index it. */
export function routeVisibility({
  launch,
  live,
}: {
  launch: boolean;
  live: number;
}): RouteVisibility {
  if (launch || live >= INDEX_MIN_LISTINGS) return "index";
  return live > 0 ? "noindex" : "missing";
}

export type PriceRange = { currencyCode: string; minorUnits: number; min: number; max: number };

/** Lowest and highest price per kg in each currency, most-used currency first. */
export function priceRanges(
  listings: readonly { currencyCode: string; minorUnits: number; pricePerKgMinor: number }[],
): PriceRange[] {
  const ranges = new Map<string, PriceRange & { n: number }>();
  for (const l of listings) {
    const r = ranges.get(l.currencyCode);
    if (r) {
      r.min = Math.min(r.min, l.pricePerKgMinor);
      r.max = Math.max(r.max, l.pricePerKgMinor);
      r.n += 1;
    } else {
      ranges.set(l.currencyCode, {
        currencyCode: l.currencyCode,
        minorUnits: l.minorUnits,
        min: l.pricePerKgMinor,
        max: l.pricePerKgMinor,
        n: 1,
      });
    }
  }
  return [...ranges.values()]
    .sort((a, b) => b.n - a.n || a.currencyCode.localeCompare(b.currencyCode))
    .map((r) => ({
      currencyCode: r.currencyCode,
      minorUnits: r.minorUnits,
      min: r.min,
      max: r.max,
    }));
}
