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
        logo: absolute("/share.png"),
        description: brand.description,
      },
      {
        "@type": "WebSite",
        "@id": absolute("/#website"),
        name: brand.name,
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

export function article(a: {
  title: string;
  description: string;
  path: string;
  published: string;
  updated: string;
}) {
  return {
    "@context": "https://schema.org",
    "@type": "Article",
    headline: a.title,
    description: a.description,
    mainEntityOfPage: absolute(a.path),
    image: absolute("/share.png"),
    datePublished: a.published,
    dateModified: a.updated,
    inLanguage: "en",
    author: { "@type": "Organization", name: brand.name, url: absolute("/about") },
    publisher: { "@type": "Organization", ...ORGANISATION, name: brand.name },
  };
}
