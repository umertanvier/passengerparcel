import type { MetadataRoute } from "next";
import { legalDocs } from "@/content/legal";

/** Public, indexable pages. Travel Help articles and country pages are added from the database. */
export const STATIC_PATHS = [
  "/",
  "/explore",
  "/parcels",
  "/routes",
  "/how-it-works",
  "/help",
  "/about",
  "/contact",
  "/safety",
  "/legal",
  ...legalDocs.map((d) => `/legal/${d.slug}`),
];

export function buildSitemap(
  siteUrl: string,
  listings: { slug: string; updatedAt: Date }[],
  help: { articles: { slug: string; updatedAt: Date }[]; countries: { code: string }[] } = {
    articles: [],
    countries: [],
  },
  /** Route pages search engines may index, e.g. "/routes/canada-to-pakistan". */
  routes: string[] = [],
  /** Live parcel requests (never samples). */
  parcels: { slug: string; updatedAt: Date }[] = [],
): MetadataRoute.Sitemap {
  return [
    ...STATIC_PATHS.map((path) => ({
      url: new URL(path, siteUrl).toString(),
      changeFrequency:
        path === "/" || path === "/explore" || path === "/parcels"
          ? ("daily" as const)
          : ("monthly" as const),
      priority: path === "/" ? 1 : 0.6,
    })),
    ...routes.map((path) => ({
      url: new URL(path, siteUrl).toString(),
      changeFrequency: "daily" as const,
      priority: 0.8,
    })),
    ...listings.map((l) => ({
      url: new URL(`/listings/${l.slug}`, siteUrl).toString(),
      lastModified: l.updatedAt,
      changeFrequency: "daily" as const,
      priority: 0.7,
    })),
    ...parcels.map((p) => ({
      url: new URL(`/parcels/${p.slug}`, siteUrl).toString(),
      lastModified: p.updatedAt,
      changeFrequency: "daily" as const,
      priority: 0.7,
    })),
    ...help.articles.map((a) => ({
      url: new URL(`/help/${a.slug}`, siteUrl).toString(),
      lastModified: a.updatedAt,
      changeFrequency: "monthly" as const,
      priority: 0.5,
    })),
    ...help.countries.map((c) => ({
      url: new URL(`/help/countries/${c.code.toLowerCase()}`, siteUrl).toString(),
      changeFrequency: "monthly" as const,
      priority: 0.5,
    })),
  ];
}
