import type { MetadataRoute } from "next";
import { guidePaths } from "@/content/guides";
import { legalDocs } from "@/content/legal";

/** Public, indexable pages. Travel Help articles and country pages are added from the database. */
export const STATIC_PATHS = [
  "/",
  "/explore",
  "/how-it-works",
  "/help",
  "/about",
  "/contact",
  "/safety",
  "/legal",
  ...guidePaths.map((g) => g.path),
  ...legalDocs.map((d) => `/legal/${d.slug}`),
];

const CHECKED = new Map(guidePaths.map((g) => [g.path, g.checked]));

export function buildSitemap(
  siteUrl: string,
  listings: { slug: string; updatedAt: Date }[],
  help: { articles: { slug: string; updatedAt: Date }[]; countries: { code: string }[] } = {
    articles: [],
    countries: [],
  },
): MetadataRoute.Sitemap {
  return [
    ...STATIC_PATHS.map((path) => {
      const checked = CHECKED.get(path);
      const daily = path === "/" || path === "/explore" || path.startsWith("/routes/");
      return {
        url: new URL(path, siteUrl).toString(),
        // Only where we know it: a made-up date teaches search engines to ignore them all.
        ...(checked && { lastModified: new Date(`${checked}T00:00:00Z`) }),
        changeFrequency: daily ? ("daily" as const) : ("monthly" as const),
        priority: path === "/" ? 1 : checked ? 0.8 : 0.6,
      };
    }),
    ...listings.map((l) => ({
      url: new URL(`/listings/${l.slug}`, siteUrl).toString(),
      lastModified: l.updatedAt,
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
