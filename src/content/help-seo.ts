/**
 * How the Travel Help articles appear in search results, and which articles to
 * read next. The articles themselves are edited in Admin → Travel Help. If
 * someone renames one there, its own title and summary are used instead, so
 * search results never describe an article that has since changed.
 */
type ArticleSeo = { article: string; title: string; description: string; related: string[] };

const articles: Record<string, ArticleSeo> = {
  "in-an-emergency": {
    article: "In an emergency abroad",
    title: "Emergency abroad: what to do first and who to call",
    description:
      "What to do in an emergency in another country: calling the local number, contacting your travel insurer, reporting a crime and getting help from your embassy.",
    related: ["travel-insurance", "travel-safety", "travel-document-checklist"],
  },
  "pre-flight-checklist": {
    article: "Pre-flight checklist",
    title: "Pre-flight checklist: the week before, the day before and the airport",
    description:
      "A simple checklist before you fly: baggage allowance, batteries and liquids, entry rules, online check-in, and what belongs in your hand luggage.",
    related: ["travel-document-checklist", "entry-customs-and-travel-advice", "travel-insurance"],
  },
  "travel-document-checklist": {
    article: "Travel document checklist",
    title: "Travel document checklist: passport, visa, insurance and copies",
    description:
      "The documents to check before an international trip: passport validity, visas and travel authorisations, bookings, insurance details and spare copies.",
    related: ["entry-customs-and-travel-advice", "pre-flight-checklist", "travel-insurance"],
  },
  "lost-or-delayed-baggage": {
    article: "Lost or delayed baggage",
    title: "Lost or delayed baggage: how to report it and claim",
    description:
      "Bag missing on arrival? How to report it before you leave the airport, which papers and receipts to keep, and why claim deadlines can be only days away.",
    related: ["airline-and-airport-help", "travel-insurance", "pre-flight-checklist"],
  },
  "airline-and-airport-help": {
    article: "Airline and airport help",
    title: "Flight delayed or cancelled: getting help from your airline",
    description:
      "What to ask your airline when a flight is delayed or cancelled, where to check your passenger rights, and how to get reliable help at the airport.",
    related: ["lost-or-delayed-baggage", "travel-insurance", "in-an-emergency"],
  },
  "travel-safety": {
    article: "Travel safety",
    title: "Travel safety tips: valuables, transport and meeting people",
    description:
      "Everyday travel safety: looking after your passport and money, choosing transport, meeting people you found online, and payment scams to avoid.",
    related: ["in-an-emergency", "carrying-items-for-others", "travel-document-checklist"],
  },
  "entry-customs-and-travel-advice": {
    article: "Entry, customs and travel advice",
    title: "Entry requirements and customs rules: where to check them",
    description:
      "Where to find the official visa, passport and customs rules for your destination, what commonly has to be declared, and where travel advice comes from.",
    related: ["carrying-items-for-others", "travel-document-checklist", "pre-flight-checklist"],
  },
  "travel-insurance": {
    article: "Travel insurance",
    title: "Travel insurance: what to check before you buy",
    description:
      "What to look for in a travel insurance policy: medical cover, exclusions, baggage, delays and the excess, plus the details to save before you go.",
    related: ["lost-or-delayed-baggage", "in-an-emergency", "pre-flight-checklist"],
  },
  "carrying-items-for-others": {
    article: "Carrying items for others",
    title: "Carrying items for someone else in your luggage: what to check",
    description:
      "Before you carry anything for another person: airline and customs rules, inspecting the contents yourself, when to refuse, and what to tell customs.",
    related: ["entry-customs-and-travel-advice", "travel-safety", "pre-flight-checklist"],
  },
};

export function articleSeo(a: { slug: string; title: string; summary: string }) {
  const seo = articles[a.slug];
  return seo && seo.article === a.title
    ? { title: seo.title, description: seo.description }
    : { title: a.title, description: a.summary };
}

/** Good next reads after a country's emergency page. */
export const COUNTRY_RELATED = [
  "in-an-emergency",
  "entry-customs-and-travel-advice",
  "travel-insurance",
];

export const relatedArticles = (slug: string) => articles[slug]?.related ?? [];
export const articleSeoSlugs = Object.keys(articles);
