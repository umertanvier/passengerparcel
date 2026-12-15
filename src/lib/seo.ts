import type { Metadata } from "next";
import { brand } from "@/config/brand.config";
import { describeServices, isUnified, URGENT_SERVICES, type EmergencyService } from "@/lib/help";

/** The picture shown when a page is shared. Made from the logo; 1200 × 630. */
const shareImage = {
  url: "/share.png",
  width: 1200,
  height: 630,
  alt: `${brand.name}: find or list unused luggage space by route and date`,
};

/**
 * Title, description, canonical address and sharing tags for one public page.
 * Next.js replaces `openGraph` as a whole, so a page that only set its title
 * would be shared under the site's general title and description.
 */
export function pageMetadata({
  title,
  description,
  path,
  branded = false,
}: {
  title: string;
  description: string;
  /** The page's one true address. Leave out for pages search engines should skip. */
  path?: string;
  /** The title already has the brand name in it, so don't add it again. */
  branded?: boolean;
}): Metadata {
  return {
    title: branded ? { absolute: title } : title,
    description,
    alternates: path ? { canonical: path } : undefined,
    openGraph: {
      type: "website",
      siteName: brand.name,
      title,
      description,
      url: path,
      images: [shareImage],
    },
  };
}

/** "the Netherlands", "the United States", but "Spain". */
export function countryInText(name: string) {
  return /^(United |Bahamas|Comoros|Falkland|Gambia|Isle of|Maldives|Philippines|U\.S\.)|(Islands|Netherlands|Republic|Territor(y|ies))$/.test(
    name,
  )
    ? `the ${name}`
    : name;
}

type CountryNumber = { number: string; services: readonly EmergencyService[] };

const listWords = (words: string[]) =>
  words.length < 2 ? words.join("") : `${words.slice(0, -1).join(", ")} and ${words.at(-1)}`;

/** Title and description for a country's emergency page, from its checked numbers only. */
export function countryHelpText(name: string, numbers: readonly CountryNumber[]) {
  const place = countryInText(name);
  const urgent = numbers.filter((n) => n.services.some((s) => URGENT_SERVICES.includes(s)));
  if (urgent.length === 0) {
    return {
      title: `Emergency help and travel advice for ${place}`,
      description: `Where to find official emergency numbers, travel advice and embassy help for ${place}.`,
    };
  }
  // One number for everything can go in the title. Separate ones can't safely: a cut-off
  // title could show the police number to someone who needs an ambulance.
  const unified = urgent.filter((n) => isUnified(n.services)).map((n) => n.number);
  const services = listWords(
    (["police", "ambulance", "fire"] as const).filter((s) =>
      urgent.some((n) => n.services.includes(s)),
    ),
  );
  const title =
    unified.length > 0
      ? `Emergency number${unified.length > 1 ? "s" : ""} in ${place}: ${listWords(unified)}`
      : `Emergency numbers in ${place}: ${services}`;
  const listed = urgent
    .slice(0, 3)
    .map((n) => `${n.number} (${describeServices(n.services).toLowerCase()})`)
    .join(", ");
  return {
    title,
    description: `Who to call in an emergency in ${place}: ${listed}. Each number links to its official source and shows when we checked it.`,
  };
}
