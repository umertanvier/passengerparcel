import { brand } from "@/config/brand.config";

/**
 * schema.org descriptions of the site. They only repeat what the page already
 * says: nothing here may claim ratings, verification, delivery or prices.
 */
const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000";
const absolute = (path: string) => new URL(path, siteUrl).toString();
const ORGANISATION = { "@id": absolute("/#organization") };

export function siteGraph() {
  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "Organization",
        ...ORGANISATION,
        name: brand.name,
        url: absolute("/"),
        logo: absolute("/apple-icon.png"),
        description: brand.description,
      },
      {
        "@type": "WebSite",
        "@id": absolute("/#website"),
        name: brand.name,
        alternateName: "Passenger Parcel",
        url: absolute("/"),
        inLanguage: "en",
        publisher: ORGANISATION,
      },
    ],
  };
}

export type Crumb = { name: string; path: string };

export function breadcrumbs(crumbs: readonly Crumb[]) {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [{ name: "Home", path: "/" }, ...crumbs].map((c, i) => ({
      "@type": "ListItem",
      position: i + 1,
      name: c.name,
      item: absolute(c.path),
    })),
  };
}
