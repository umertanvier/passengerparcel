import { launchRoute, LAUNCH_ROUTES } from "@/content/routes";
import type { Database } from "@/db/create-db";
import {
  parseRouteSlug,
  routePath,
  routeVisibility,
  type RouteCountry,
  type RouteVisibility,
} from "@/lib/routes";
import { getLiveRouteCounts, getRouteListings } from "@/server/listings/search";
import { getEnabledCountries } from "@/server/listings/service";

export type RouteSummary = {
  from: RouteCountry;
  to: RouteCountry;
  path: string;
  live: number;
  launch: boolean;
  visibility: Exclude<RouteVisibility, "missing">;
};

type Options = { now?: Date; includeDemo: boolean };

/**
 * Every route that has a page: launch routes, then any other pair of countries
 * with live listings. Launch routes come first in their set order, the rest by
 * number of listings.
 */
export async function listRoutes(db: Database, opts: Options): Promise<RouteSummary[]> {
  const [countries, counts] = await Promise.all([
    getEnabledCountries(db),
    getLiveRouteCounts(db, opts),
  ]);
  const byCode = new Map(
    countries.map((c) => [c.code.trim(), { code: c.code.trim(), name: c.name }]),
  );
  const live = new Map(counts.map((c) => [`${c.from.trim()}>${c.to.trim()}`, c.live]));

  const routes: RouteSummary[] = [];
  const add = (fromCode: string, toCode: string, launch: boolean) => {
    const from = byCode.get(fromCode);
    const to = byCode.get(toCode);
    if (!from || !to) return; // A country closed to listings has no route pages.
    const n = live.get(`${fromCode}>${toCode}`) ?? 0;
    const visibility = routeVisibility({ launch, live: n });
    if (visibility === "missing") return;
    routes.push({ from, to, path: routePath(from, to), live: n, launch, visibility });
  };

  for (const r of LAUNCH_ROUTES) add(r.from, r.to, true);
  const others = counts
    .filter((c) => !launchRoute(c.from.trim(), c.to.trim()))
    .sort((a, b) => b.live - a.live);
  for (const c of others) add(c.from.trim(), c.to.trim(), false);
  return routes;
}

/** One route page's data, or null when the page shouldn't exist. */
export async function getRoute(db: Database, slug: string, opts: Options) {
  const countries = (await getEnabledCountries(db)).map((c) => ({
    code: c.code.trim(),
    name: c.name,
  }));
  const pair = parseRouteSlug(slug, countries);
  if (!pair) return null;
  const launch = launchRoute(pair.from.code, pair.to.code);
  const listings = await getRouteListings(db, { from: pair.from.code, to: pair.to.code }, opts);
  const visibility = routeVisibility({ launch: Boolean(launch), live: listings.length });
  if (visibility === "missing") return null;
  return {
    ...pair,
    path: routePath(pair.from, pair.to),
    launch,
    listings,
    visibility,
  };
}
