/** Every legal document, in the order and groups the Legal Centre shows them. */

export type LegalDate = { iso: string; label: string };

/** The day this set of documents was published. Change a document's own date when its wording changes. */
const PUBLISHED: LegalDate = { iso: "2026-12-13", label: "13 December 2026" };

export const legalGroups = [
  {
    title: "The agreement",
    docs: [
      {
        slug: "terms",
        title: "Terms and Conditions",
        summary: "The agreement between you and us, and where our role begins and ends.",
      },
      {
        slug: "user-responsibilities",
        title: "User Responsibilities",
        summary: "What each side of an arrangement must check and do.",
      },
      {
        slug: "acceptable-use",
        title: "Acceptable Use Policy",
        summary: "How to behave here, and what happens when someone doesn’t.",
      },
    ],
  },
  {
    title: "Listings and goods",
    docs: [
      {
        slug: "listing-rules",
        title: "Listing Rules",
        summary: "What a listing must say, what can be changed and when it ends.",
      },
      {
        slug: "prohibited-items",
        title: "Prohibited Items Policy",
        summary: "What must never be listed, requested or carried.",
      },
    ],
  },
  {
    title: "Money",
    docs: [
      {
        slug: "fees",
        title: "Payment and Fees Policy",
        summary: "The one fee we charge, how it’s worked out and the free launch period.",
      },
      {
        slug: "refunds",
        title: "Refund and Cancellation Policy",
        summary: "When a listing fee is returned, and how to cancel a listing.",
      },
    ],
  },
  {
    title: "Your data",
    docs: [
      {
        slug: "privacy",
        title: "Privacy Policy",
        summary: "What we collect, why, who handles it and how long we keep it.",
      },
      {
        slug: "cookies",
        title: "Cookie Policy",
        summary: "The few cookies we set, by name, and how to refuse or clear them.",
      },
    ],
  },
  {
    title: "When things go wrong",
    docs: [
      {
        slug: "disclaimer",
        title: "Platform Disclaimer",
        summary: "What we don’t do, check or guarantee.",
      },
      {
        slug: "liability",
        title: "Limitation of Liability",
        summary: "What we answer for, and what we don’t.",
      },
      {
        slug: "disputes",
        title: "Dispute Resolution",
        summary: "How to settle a problem with another user, or with us.",
      },
    ],
  },
] as const;

export const legalDocs = legalGroups.flatMap((g) => [...g.docs]);
export type LegalSlug = (typeof legalDocs)[number]["slug"];

/** What search results say about each document. Not part of the documents themselves. */
export const legalDescriptions: Record<LegalSlug, string> = {
  terms:
    "The terms for using PassengerParcel: what the service is, accounts, listings, fees, contact details, arrangements between users, and responsibility.",
  "user-responsibilities":
    "What travellers offering luggage space and people who want something carried must each check: customs, permits, ownership, loss, damage and fraud.",
  "acceptable-use":
    "The rules for behaving well on PassengerParcel: how to treat people, what the service is for, what you may post, and what happens if you break them.",
  "listing-rules":
    "What a luggage space listing and a parcel request must include, from a real route and date to a full list of contents, and what can change once they’re live.",
  "prohibited-items":
    "What must never be listed, requested or carried in shared luggage space, from drugs and weapons to sealed packages, and what senders must do.",
  fees: "How the fee for publishing a luggage space listing is worked out, what it covers, how the free launch period works, and why searching is always free.",
  refunds:
    "When a PassengerParcel listing fee is refunded in full, when it isn’t, how refunds reach you, and how to cancel a listing or an arrangement.",
  privacy:
    "What personal information PassengerParcel collects, why we need it, who handles it, how long we keep it, and the choices and rights you have.",
  cookies:
    "Every cookie PassengerParcel sets, by name and purpose, how optional analytics works, and how to change your choice or clear cookies.",
  disclaimer:
    "What PassengerParcel does not do, check or guarantee as a listing platform, including goods, travellers, travel information and the website.",
  liability:
    "What PassengerParcel is and isn’t responsible for, what we never exclude, and where users answer for their own goods, journeys and dealings.",
  disputes:
    "How to settle a problem with another PassengerParcel user, complain about us, or challenge a decision on your listing or account, and where to go next.",
};

/** Documents whose wording changed after the first publication. */
const UPDATED: Partial<Record<LegalSlug, LegalDate>> = {
  // Optional Google Analytics, and how we ask for consent.
  cookies: { iso: "2026-12-14", label: "14 December 2026" },
  // Free launch period with no end date; notice on the Fees page before any fee applies.
  fees: { iso: "2026-12-19", label: "19 December 2026" },
  refunds: { iso: "2026-12-19", label: "19 December 2026" },
  // Parcel requests added.
  terms: { iso: "2026-12-19", label: "19 December 2026" },
  "listing-rules": { iso: "2026-12-19", label: "19 December 2026" },
  "acceptable-use": { iso: "2026-12-19", label: "19 December 2026" },
  "prohibited-items": { iso: "2026-12-19", label: "19 December 2026" },
  privacy: { iso: "2026-12-19", label: "19 December 2026" },
  "user-responsibilities": { iso: "2026-12-19", label: "19 December 2026" },
};

export function legalDoc(slug: LegalSlug) {
  const doc = legalDocs.find((d) => d.slug === slug)!;
  return {
    ...doc,
    href: `/legal/${slug}`,
    effective: PUBLISHED,
    updated: UPDATED[slug] ?? PUBLISHED,
  };
}

export const LEGAL_PUBLISHED = PUBLISHED;
