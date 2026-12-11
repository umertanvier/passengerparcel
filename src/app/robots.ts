import type { MetadataRoute } from "next";

const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000";

/**
 * Search engines may index the site only when APP_ENV=production.
 * Development, demo and preview deployments are blocked, so sample data and
 * unfinished pages never appear in search results.
 */
export default function robots(): MetadataRoute.Robots {
  if (process.env.APP_ENV !== "production") {
    return { rules: { userAgent: "*", disallow: "/" } };
  }
  return {
    rules: { userAgent: "*", allow: "/", disallow: ["/api/", "/dashboard/", "/admin/"] },
    sitemap: new URL("/sitemap.xml", siteUrl).toString(),
  };
}
