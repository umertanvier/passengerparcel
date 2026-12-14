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
        summary: "The one fee we charge, how it’s worked out and the free trial.",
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

/** Documents whose wording changed after the first publication. */
const UPDATED: Partial<Record<LegalSlug, LegalDate>> = {
  // Optional Google Analytics, and how we ask for consent.
  privacy: { iso: "2026-12-14", label: "14 December 2026" },
  cookies: { iso: "2026-12-14", label: "14 December 2026" },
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
