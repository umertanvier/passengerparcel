import type { MetadataRoute } from "next";
import { connection } from "next/server";
import { getDb } from "@/db";
import { buildSitemap } from "@/lib/sitemap";
import { listPublishedHelpPaths } from "@/server/help/service";
import { getPublicListingSlugs } from "@/server/listings/search";

const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000";

/** Built per request so it always lists the current live listings (never sample data). */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  await connection();
  const db = getDb();
  const [listings, help] = await Promise.all([
    getPublicListingSlugs(db),
    listPublishedHelpPaths(db),
  ]);
  return buildSitemap(siteUrl, listings, help);
}
