/**
 * Guides and route pages. Every fact on them links to its source and shows
 * the day it was checked. When you recheck a page, change its `checked` date:
 * the page, the sitemap and the structured data all read it from here.
 */
export type GuideInfo = {
  path: string;
  /** Page heading, and the link text used elsewhere. */
  heading: string;
  /** Title in search results. */
  title: string;
  description: string;
  published: string;
  /** YYYY-MM-DD: the day the sources were last read. */
  checked: string;
};

const FIRST = "2026-12-16";

export const guides = {
  airlineRules: {
    path: "/guides/carrying-items-for-others-airline-rules",
    heading: "Can you carry items for someone else on a plane?",
    title: "Can you carry items for someone else on a plane? Airline rules",
    description:
      "What Emirates, Qatar Airways, Air Arabia, KLM, Gulf Air, Turkish Airlines and others say about carrying things for other people, with links to each airline’s terms.",
    published: FIRST,
    checked: FIRST,
  },
  pakistanCustoms: {
    path: "/guides/pakistan-customs-baggage-rules",
    heading: "What you can bring into Pakistan: the baggage rules",
    title: "Pakistan customs baggage rules: phones, laptops and gifts",
    description:
      "What Pakistan’s Baggage Rules 2006 let passengers bring duty-free, how many phones and laptops, what counts as a commercial quantity, and the fine for it.",
    published: FIRST,
    checked: FIRST,
  },
  sellSpace: {
    path: "/guides/sell-unused-luggage-space",
    heading: "Can you sell unused luggage space?",
    title: "Can you sell unused luggage space? What to check first",
    description:
      "When you can offer spare luggage space on a flight, when your airline won’t allow it, how to set a price per kg, and the checks to make before you agree.",
    published: FIRST,
    checked: FIRST,
  },
} as const satisfies Record<string, GuideInfo>;

export const guideList: readonly GuideInfo[] = Object.values(guides);
export const GUIDES_PATH = "/guides";

export type RouteOption = {
  name: string;
  limit: string;
  goodFor: string;
  source: { label: string; url: string };
};

export type RouteInfo = GuideInfo & {
  from: { search: string; name: string };
  to: { search: string; name: string };
  answer: string;
  options: readonly RouteOption[];
  /** Extra advice that applies to this route only. */
  note?: { text: string; source: { label: string; url: string } };
};

/**
 * Routes with a page of their own. Add one only when it has at least five
 * recent listings and you can write its options and rules from sources.
 * Swapping country names into the same text makes a doorway page, which
 * Google's spam policies forbid.
 */
export const routes = {
  canadaPakistan: {
    path: "/routes/canada-to-pakistan",
    heading: "Sending something from Canada to Pakistan",
    title: "Send a parcel from Canada to Pakistan: post, courier or traveller",
    description:
      "Compare ways to send a parcel or documents from Canada to Pakistan: Canada Post limits, couriers, and travellers with spare luggage space, plus customs rules.",
    published: FIRST,
    checked: FIRST,
    from: { search: "Canada", name: "Canada" },
    to: { search: "Pakistan", name: "Pakistan" },
    answer:
      "For most parcels, use Canada Post or a courier: you get a receipt and a customs form, and cover for loss is available on some services. Asking a traveller can suit something small and simple, but only if their airline allows it and they can open and check the item.",
    options: [
      {
        name: "Canada Post Small Packet",
        limit: "Up to 2 kg",
        goodFor: "Small, low-value items when you aren’t in a hurry",
        source: {
          label: "Canada Post: Pakistan",
          url: "https://www.canadapost-postescanada.ca/cpc/en/support/personal/international-destination-details.page?countrycode=PK",
        },
      },
      {
        name: "Canada Post Xpresspost or surface parcel",
        limit: "Up to 30 kg, with cover available up to $1,000",
        goodFor: "Heavier parcels, or anything you want covered",
        source: {
          label: "Canada Post: Pakistan",
          url: "https://www.canadapost-postescanada.ca/cpc/en/support/personal/international-destination-details.page?countrycode=PK",
        },
      },
      {
        name: "Courier",
        limit: "Depends on the company",
        goodFor: "Urgent documents and valuable goods that need tracking",
        source: {
          label: "Compare courier rates on Easyship",
          url: "https://www.easyship.com/en-ca/shipping-rate-calculator/canada-to-pakistan",
        },
      },
      {
        name: "A traveller with spare space",
        limit: "Whatever they list, usually a few kg",
        goodFor: "Small, everyday items you can hand over in person and show openly",
        source: {
          label: "Check the airline’s rules first",
          url: "/guides/carrying-items-for-others-airline-rules",
        },
      },
    ],
    note: {
      text: "This page is about sending things out of Canada. Canada’s border agency tells travellers never to carry a gift, package or luggage for anyone across a border or through customs, and holds the person carrying it responsible.",
      source: {
        label: "Canada Border Services Agency",
        url: "https://www.cbsa-asfc.gc.ca/security-securite/smuggling-trafic-eng.html",
      },
    },
  },
  ukPakistan: {
    path: "/routes/uk-to-pakistan",
    heading: "Sending something from the UK to Pakistan",
    title: "Send a parcel from the UK to Pakistan: courier, box or traveller",
    description:
      "Compare ways to send a parcel from the UK to Pakistan: courier prices, flat-rate boxes up to 30 kg, and travellers with spare luggage space, plus customs rules.",
    published: FIRST,
    checked: FIRST,
    from: { search: "United Kingdom", name: "the UK" },
    to: { search: "Pakistan", name: "Pakistan" },
    answer:
      "Couriers are competitive on this route, so check them first, especially for anything over a couple of kilograms. Asking a traveller can suit something small and simple, but only if their airline allows it and they can open and check the item.",
    options: [
      {
        name: "Courier through a comparison site",
        limit: "Advertised from £17.09",
        goodFor: "Small and medium parcels, collected or dropped off",
        source: {
          label: "Parcel2Go: Pakistan",
          url: "https://www.parcel2go.com/parcel-delivery/pakistan",
        },
      },
      {
        name: "Flat-rate box or suitcase",
        limit: "Up to 30 kg, advertised from £85",
        goodFor: "Heavy or bulky things, where the price per kg is lowest",
        source: {
          label: "Send My Bag: Pakistan",
          url: "https://www.sendmybag.com/en-us/baggage-shipping-destinations/pakistan",
        },
      },
      {
        name: "FedEx International Priority",
        limit: "Parcels up to 68 kg, quoted at 1 to 3 working days",
        goodFor: "Urgent or valuable parcels",
        source: {
          label: "FedEx: UK to Pakistan",
          url: "https://www.fedex.com/en-gb/shipping/international/send-parcel-to-pakistan.html",
        },
      },
      {
        name: "A traveller with spare space",
        limit: "Whatever they list, usually a few kg",
        goodFor: "Small, everyday items you can hand over in person and show openly",
        source: {
          label: "Check the airline’s rules first",
          url: "/guides/carrying-items-for-others-airline-rules",
        },
      },
    ],
  },
} as const satisfies Record<string, RouteInfo>;

export const routeList: readonly RouteInfo[] = Object.values(routes);

/** Pages above, for the sitemap. */
export const guidePaths: readonly { path: string; checked: string }[] = [
  { path: GUIDES_PATH, checked: FIRST },
  ...guideList,
  ...routeList,
].map(({ path, checked }) => ({ path, checked }));
