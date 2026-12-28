/**
 * Central brand configuration (spec §11.3).
 *
 * The site name matches the planned domain (passengerparcel). Change the name,
 * tagline, colours and navigation here and the whole site updates. Colours are injected as CSS
 * variables in the root layout and consumed by the design tokens in
 * `src/app/globals.css`.
 */
export const brand = {
  name: "PassengerParcel",
  tagline: "Discover more possibilities in every journey.",
  description:
    "A marketplace for unused luggage space. Travellers list spare baggage allowance by route, date and price per kg, and you contact them directly.",
  /** Shown in the footer. Replace once the operating company is confirmed. */
  legalEntity: "PassengerParcel",
  colors: {
    /** Dark navy: primary brand colour, headings, hero backgrounds. */
    navy: "#0b1f3a",
    /** Deeper navy for gradients and footer. */
    navyDeep: "#071428",
    /** Restrained sky blue: accents, focus rings, highlights. */
    sky: "#38a3e0",
    /** Pale sky for subtle backgrounds. */
    skyMist: "#eef6fc",
  },
} as const;

/**
 * The brand's own social accounts. Linked from the footer and listed as
 * `sameAs` in the homepage's Organization structured data.
 */
export const socialLinks = [
  { label: "TikTok", handle: "@passengerparcel", href: "https://www.tiktok.com/@passengerparcel" },
] as const;

export type NavItem = { label: string; href: string };

/** Primary navigation (spec §10). */
export const mainNav: readonly NavItem[] = [
  { label: "Find Space", href: "/explore" },
  { label: "Find Parcels", href: "/parcels" },
  { label: "How It Works", href: "/how-it-works" },
  { label: "Travel Help", href: "/help" },
  { label: "About", href: "/about" },
];

/** Footer link groups, including the legal pages from spec §10.1. */
export const footerNav: readonly { title: string; items: readonly NavItem[] }[] = [
  {
    title: "Platform",
    items: [
      { label: "Find luggage space", href: "/explore" },
      { label: "Find parcel requests", href: "/parcels" },
      { label: "How It Works", href: "/how-it-works" },
      { label: "Popular routes", href: "/routes" },
      { label: "About", href: "/about" },
      { label: "Contact & Support", href: "/contact" },
    ],
  },
  {
    title: "Travel Help",
    items: [
      { label: "Help Centre", href: "/help" },
      { label: "Emergency numbers", href: "/help#emergency-numbers" },
      { label: "Safety guidelines", href: "/safety" },
      { label: "Report a listing", href: "/contact?topic=report" },
    ],
  },
  {
    title: "Legal",
    items: [
      { label: "Terms and Conditions", href: "/legal/terms" },
      { label: "Privacy Policy", href: "/legal/privacy" },
      { label: "Cookie Policy", href: "/legal/cookies" },
      { label: "Fees and Payments", href: "/legal/fees" },
      { label: "Refunds and Cancellation", href: "/legal/refunds" },
      { label: "Prohibited Items", href: "/legal/prohibited-items" },
      { label: "All legal documents", href: "/legal" },
    ],
  },
];
