/**
 * Everything written on the Travel Help page (/help). The page and its search
 * both read from here, so search can only ever find what is really on the page.
 *
 * General guidance only: no limits, fees or laws of any one airline or country.
 * Where rules vary, say so and send people to the airline or authority.
 */

export type HelpTopic = {
  /** Also the #anchor on the page. */
  id: string;
  title: string;
  summary: string;
  points: readonly string[];
  /** Other words people search with. Not shown. */
  keywords: string;
};

export const helpSections = [
  { id: "emergency-numbers", title: "Emergency numbers", nav: "Emergency numbers" },
  { id: "before-you-travel", title: "Before you travel", nav: "Before you travel" },
  { id: "airport-and-flight", title: "Airport and flight essentials", nav: "Airport & flight" },
  { id: "customs", title: "International travel and customs", nav: "Customs" },
  { id: "smart-travel", title: "Smart travel tips", nav: "Travel tips" },
  { id: "using-passengerparcel", title: "Using PassengerParcel", nav: "Using PassengerParcel" },
  { id: "guides", title: "Guides and checklists", nav: "Guides" },
  { id: "official-sources", title: "Official sources", nav: "Official sources" },
] as const;

export type HelpSectionId = (typeof helpSections)[number]["id"];

/** A. The tickable checklist. */
export const checklist: readonly HelpTopic[] = [
  {
    id: "documents",
    title: "Documents to keep close",
    summary: "Keep these in your hand luggage, with a copy stored somewhere else.",
    points: [
      "Passport, valid for the whole trip and for any extra months your destination asks for",
      "Visa or travel authorisation, including for countries you only pass through",
      "Tickets, accommodation details and proof of onward travel",
      "Insurance policy number and the insurer’s emergency line",
      "Copies of the important pages, kept apart from the originals",
    ],
    keywords: "passport visa papers id identity insurance copies esta eta boarding pass",
  },
  {
    id: "packing",
    title: "Packing",
    summary: "Weigh the bag once it is completely packed, not before.",
    points: [
      "Look up your airline’s baggage allowance for this exact ticket",
      "Put medicines, chargers and one change of clothes in your hand luggage",
      "Label bags inside and out with a name, phone number and email",
      "Take a photo of the packed bag and its contents",
      "Leave a little weight spare for the journey home",
    ],
    keywords: "pack suitcase bag luggage label weigh what to bring medicine",
  },
  {
    id: "before-departure",
    title: "Before departure day",
    summary: "The checks that are hard to fix once you are at the airport.",
    points: [
      "Read your government’s travel advice for the destination",
      "Check in online and confirm the terminal",
      "Tell your bank you are travelling, and carry more than one way to pay",
      "Look up the local emergency number and your embassy’s contact details",
      "Share your itinerary with someone at home",
    ],
    keywords: "check in online terminal bank card advice emergency number embassy itinerary",
  },
  {
    id: "at-the-airport",
    title: "At the airport",
    summary: "Your airline or airport publishes how early to arrive. Go by that.",
    points: [
      "Arrive in good time for bag drop, security and passport control",
      "Have liquids and electronics ready if security asks for them",
      "Keep your bags with you at all times",
      "Check the screens for your gate, as it can change",
      "Never take a bag through for someone you don’t know",
    ],
    keywords: "security liquids gate boarding arrive early check-in passport control queue",
  },
];

/** B. Airport and flight. */
export const flightTopics = {
  allowance: {
    id: "baggage-allowance",
    title: "Understanding your allowance",
    summary: "Your allowance comes from your ticket, not from the airport.",
    points: [
      "Some airlines count bags, some count total weight, and some limit both.",
      "It can differ by fare, route and cabin, even on the same airline.",
      "If another airline operates one of your flights, its rules may apply. Check your booking.",
    ],
    keywords: "baggage allowance luggage limit how many bags free kg pieces fare",
  },
  weight: {
    id: "weight-limits",
    title: "Weight limits",
    summary: "There are usually two limits: your total, and the heaviest a single bag can be.",
    points: [
      "Weigh at home with a luggage scale and leave a margin, as scales differ.",
      "Paying for extra weight in advance is often cheaper than at the desk.",
      "Planning to offer space? Pack your own things first, then weigh what is really left.",
    ],
    keywords: "overweight excess heavy kg kilograms scale extra baggage fee spare",
  },
  connections: {
    id: "connecting-flights",
    title: "Connections and transit",
    summary: "First find out whether your flights are on one booking or several.",
    points: [
      "On one booking, bags are often sent through to the end. Ask at check-in and read the tag.",
      "On separate bookings, you may need to collect your bags and check in again.",
      "Some countries need a transit visa even if you never leave the airport.",
    ],
    keywords: "transit layover stopover transfer connecting through-checked self transfer missed",
  },
} satisfies Record<string, HelpTopic>;

export const cabinOrHold: HelpTopic & {
  columns: readonly { title: string; note: string; items: readonly string[] }[];
} = {
  id: "cabin-or-checked",
  title: "Cabin bag or checked bag?",
  summary: "A starting point. Your airline and the airport’s security rules have the final say.",
  points: [],
  keywords:
    "carry on hand luggage hold checked baggage liquids batteries power bank allowed knife scissors",
  columns: [
    {
      title: "Keep with you",
      note: "Cabin bag",
      items: [
        "Passport, documents and money",
        "Medicines you need on the trip",
        "Phone, laptop and valuables",
        "Spare batteries and power banks",
        "Keys and anything irreplaceable",
      ],
    },
    {
      title: "Check in",
      note: "Hold bag",
      items: [
        "Liquids over the security limit",
        "Scissors, tools and sharp objects",
        "Bulky clothes and shoes",
        "Full-size toiletries",
        "Anything you can manage without for a day",
      ],
    },
    {
      title: "Ask first",
      note: "Your airline",
      items: [
        "Medical devices and injections",
        "Sports equipment and instruments",
        "E-cigarettes and vapes",
        "Large or removable batteries",
        "Fragile or unusually valuable items",
      ],
    },
  ],
};

export const delayedBag: HelpTopic = {
  id: "delayed-or-lost-luggage",
  title: "If your bag doesn’t arrive",
  summary: "Most of what helps happens before you leave the baggage hall.",
  points: [
    "Go to your airline’s baggage desk before you leave the arrivals area.",
    "Get a written report with a reference number, and keep your bag tags and boarding pass.",
    "Keep receipts for essentials you have to buy while you wait.",
    "Check the airline’s deadline for a written claim. It can be a matter of days.",
  ],
  keywords: "lost luggage missing baggage delayed damaged suitcase claim compensation report",
};

/** C. Customs. */
export const customsTopics = {
  why: {
    id: "why-customs-rules-differ",
    title: "Why the rules change at the border",
    summary:
      "Each country decides what may come in, how much, and what it costs. Something ordinary at home can be taxed, limited or illegal where you land.",
    points: [
      "Rules can also apply when you leave a country, and in the countries you pass through.",
      "They change, sometimes at short notice. Check close to your travel date.",
    ],
    keywords: "customs law import export country rules border duty allowance",
  },
  classes: {
    id: "restricted-and-prohibited-items",
    title: "Prohibited, restricted or declared",
    summary: "Almost every customs rule puts an item in one of three groups.",
    points: [
      "Prohibited: It can’t come in at all. Illegal drugs and counterfeit goods are common examples.",
      "Restricted: It is allowed with conditions, such as a permit, paperwork or a limit. Medicines, food, plants and animal products often fall here.",
      "Declared: It is allowed, but you must tell customs and may pay duty or tax. Goods over the allowance and large amounts of cash are typical.",
    ],
    keywords:
      "restricted prohibited banned items not allowed food medicine alcohol tobacco cash plants meat drugs weapons counterfeit",
  },
  declaring: {
    id: "declaring-goods",
    title: "Declaring goods",
    summary: "If you are not sure whether to declare something, declare it.",
    points: [
      "Keep receipts, so you can show what items are and what they cost.",
      "Gifts and items carried for other people usually count too.",
      "Answer officers’ questions fully and honestly. Failing to declare can be an offence.",
    ],
    keywords: "declare declaration duty tax red channel green channel receipts gifts value",
  },
  forOthers: {
    id: "carrying-for-someone-else",
    title: "Carrying something for someone else",
    summary: "At the border, whatever is in your bag is yours to answer for.",
    points: [
      "Check the official customs website of every country on the route before you agree. Don’t rely on what the sender, or a listing, tells you.",
      "See and inspect every item yourself. Never accept a sealed package.",
      "Check that your airline allows you to carry goods for another person.",
      "If you are asked whether you are carrying anything for someone else, say yes.",
    ],
    keywords: "carry package parcel for others friend send items sealed inspect courier",
  },
} satisfies Record<string, HelpTopic>;

/** D. Tips. */
export const tips: readonly HelpTopic[] = [
  {
    id: "keeping-belongings-secure",
    title: "Keep what matters within reach",
    summary: "Most losses happen in ordinary moments: queues, taxis, café tables.",
    points: [
      "Split cards and cash between two places, so one loss doesn’t leave you with nothing.",
      "Keep bags closed and in front of you in crowds, and count them every time you move.",
      "Turn on tracking for your phone before you leave, and note your bank’s number elsewhere.",
      "If something is stolen, get a police report. Insurers usually ask for one.",
    ],
    keywords: "theft stolen pickpocket secure belongings valuables money safe wallet",
  },
  {
    id: "managing-documents",
    title: "Put every booking in one place",
    summary: "You should be able to find anything in seconds, even with no signal.",
    points: [
      "Save tickets, bookings and insurance for offline use, and carry the essentials on paper.",
      "Make sure the name on every booking matches your passport.",
      "Keep a copy of your passport somewhere you can reach from another device.",
    ],
    keywords: "documents bookings offline copies name ticket organise email confirmations",
  },
  {
    id: "staying-connected",
    title: "Stay connected without a surprise bill",
    summary: "Decide how you will get online before you land.",
    points: [
      "Ask your provider what roaming costs at your destination, or compare a local SIM or eSIM.",
      "Download maps, translations and tickets while you still have Wi-Fi.",
      "Avoid banking on public Wi-Fi, and never share a one-time code with anyone.",
    ],
    keywords: "roaming sim esim wifi internet phone data mobile maps translate vpn",
  },
  {
    id: "common-mistakes",
    title: "Avoid the mistakes everyone makes once",
    summary: "Each of these is quick to check at home and slow to fix at a desk.",
    points: [
      "Assuming a passport is fine because it hasn’t expired. Many countries ask for extra months.",
      "Forgetting that a stopover can have its own visa and customs rules.",
      "Packing medicines without the prescription or original box.",
      "Booking a tight connection on two separate tickets.",
      "Buying insurance after something has already gone wrong.",
    ],
    keywords: "mistakes errors forget passport expiry validity six months prescription",
  },
  {
    id: "on-arrival",
    title: "Make the first hour easy",
    summary: "You will be tired when you land, so settle these in advance.",
    points: [
      "Know how you are getting from the airport, and use licensed taxis or official transport.",
      "Have the address of your first night written in the local language.",
      "Carry a little local money, in case a card isn’t accepted.",
      "Learn the basics of local law and custom, including what not to photograph.",
    ],
    keywords: "arrival arrive taxi transport currency cash address local language customs culture",
  },
];

/** E. Using PassengerParcel. The notes match the fields of a real listing. */
export const listingTopic: HelpTopic & {
  notes: readonly { field: string; value: string; body: string }[];
} = {
  id: "reading-a-listing",
  title: "How to read a listing",
  summary: "A listing is an invitation to talk. It is not a booking.",
  points: [],
  keywords: "listing meaning price per kg capacity space enquiries until route date understand",
  notes: [
    {
      field: "Route",
      value: "Karachi to Toronto",
      body: "Where the traveller is flying from and to. Agree yourselves exactly where you would meet at each end.",
    },
    {
      field: "Departure",
      value: "14 March",
      body: "The day they leave, not the day anything arrives. Flights move, so ask for the arrival plan too.",
    },
    {
      field: "Space available",
      value: "8 kg",
      body: "The most they can offer, including packaging. It may already be promised, so ask what is left.",
    },
    {
      field: "Price per kg",
      value: "US$12",
      body: "The asking price. Multiply it by the weight to compare: here, 3 kg would be US$36. Customs duty is separate.",
    },
    {
      field: "Enquiries until",
      value: "10 March",
      body: "The last day to get in touch. After this the listing stops taking enquiries.",
    },
  ],
};

export const guidanceTopics = {
  travellers: {
    id: "checks-for-travellers",
    title: "If you are travelling",
    summary: "Check before you say yes.",
    points: [
      "Your airline allows you to carry goods for someone else.",
      "The item is legal to take out, through and into every country on your route.",
      "You have seen it unpacked and know exactly what it is.",
      "It still fits your allowance once you have packed your own things.",
    ],
    keywords: "traveller checks accept carry before agree offer space seller publish",
  },
  searchers: {
    id: "checks-for-senders",
    title: "If you are looking for space",
    summary: "Check before you commit.",
    points: [
      "The dates and cities work for you at both ends.",
      "The item is allowed on the flight and at customs.",
      "You have agreed the total price, not only the price per kg.",
      "You both know what happens if the flight changes or is cancelled.",
    ],
    keywords: "buyer sender checks looking for space find send before arranging",
  },
  details: {
    id: "describing-an-item",
    title: "Describe the item clearly",
    summary: "A good first message answers these, so nobody has to guess.",
    points: [
      "What it is, and what it is made of",
      "Weight and size, with packaging",
      "What it is worth, with a receipt if you have one",
      "Clear photos, unpacked",
      "Who hands it over, who collects it, and where",
    ],
    keywords: "message communicate package details contact ask questions photos weight value",
  },
  safety: {
    id: "staying-safe",
    title: "Stay safe, or walk away",
    summary: "You can say no at any point, even at the last minute.",
    points: [
      "Meet in a busy public place and tell someone where you will be.",
      "Keep a written record of what you agree.",
      "Never pay by gift card or cryptocurrency, or share codes or copies of ID.",
      "A verified email or phone number doesn’t prove who someone is.",
      "Pressure, secrecy or a sealed package are reasons to stop.",
    ],
    keywords: "safety scam fraud suspicious payment meet trust report danger",
  },
} satisfies Record<string, HelpTopic>;

/** G. Official sources. Each address was opened or looked up on LINKS_CHECKED. */
export const LINKS_CHECKED = "13 December 2026";

export const officialSources: readonly {
  id: string;
  title: string;
  summary: string;
  keywords: string;
  links: readonly { label: string; url: string }[];
}[] = [
  {
    id: "countries",
    title: "Advice for your destination",
    summary: "Safety, entry rules and local emergency contacts, country by country.",
    keywords: "travel advice country safety visa entry requirements emergency numbers police",
    links: [
      { label: "United Kingdom", url: "https://www.gov.uk/foreign-travel-advice" },
      {
        label: "United States",
        url: "https://travel.state.gov/en/international-travel/travel-advisories.html",
      },
      { label: "Canada", url: "https://travel.gc.ca/travelling/advisories" },
      { label: "Australia", url: "https://www.smartraveller.gov.au/destinations" },
      { label: "Ireland", url: "https://www.ireland.ie/en/dfa/overseas-travel/advice/" },
      { label: "New Zealand", url: "https://www.safetravel.govt.nz/destinations" },
    ],
  },
  {
    id: "embassy-help",
    title: "Embassies and consulates",
    summary:
      "Help with a lost passport, an arrest, a hospital stay or reaching family. Use your own country’s; its foreign ministry lists every embassy abroad.",
    keywords: "embassy consulate lost passport stolen arrested consular help abroad",
    links: [
      { label: "British embassies", url: "https://www.gov.uk/world/embassies" },
      { label: "US embassies", url: "https://www.usembassy.gov/" },
    ],
  },
  {
    id: "baggage-rules",
    title: "What you can pack",
    summary: "Security and safety rules. Check your airline’s own website as well.",
    keywords: "baggage rules hand luggage liquids batteries dangerous goods security allowed pack",
    links: [
      {
        label: "IATA baggage rules",
        url: "https://www.iata.org/en/programs/ops-infra/baggage/passenger-baggage-rules/",
      },
      { label: "UK hand luggage", url: "https://www.gov.uk/hand-luggage-restrictions" },
      {
        label: "US security (TSA)",
        url: "https://www.tsa.gov/travel/security-screening/whatcanibring/all",
      },
      { label: "US dangerous goods (FAA)", url: "https://www.faa.gov/hazmat/packsafe" },
    ],
  },
  {
    id: "customs-authorities",
    title: "Customs",
    summary: "Find the customs authority of each country on your route.",
    keywords: "customs authority duty free allowance bring goods declare import",
    links: [
      {
        label: "Customs authorities worldwide (WCO)",
        url: "https://www.wcoomd.org/en/about-us/wco-members/membership.aspx",
      },
      {
        label: "Into the UK",
        url: "https://www.gov.uk/bringing-goods-into-uk-personal-use",
      },
      { label: "Into the US", url: "https://www.cbp.gov/travel" },
    ],
  },
  {
    id: "health-and-rights",
    title: "Health and passenger rights",
    summary: "Vaccines and health notices, and what airlines may owe you for delays.",
    keywords: "vaccine vaccination health medicine passenger rights delay cancelled flight refund",
    links: [
      { label: "WHO travel advice", url: "https://www.who.int/travel-advice" },
      { label: "US CDC travel health", url: "https://wwwnc.cdc.gov/travel" },
      {
        label: "EU air passenger rights",
        url: "https://europa.eu/youreurope/citizens/travel/passenger-rights/air/index_en.htm",
      },
      { label: "UK air passengers (CAA)", url: "https://www.caa.co.uk/air-passengers/" },
    ],
  },
];

/** Suggested searches under an empty or unsuccessful search. */
export const popularSearches = [
  "Lost luggage",
  "Power bank",
  "Passport",
  "Declare",
  "Price per kg",
];

const entry = (
  section: HelpSectionId,
  t: Pick<HelpTopic, "id" | "title" | "summary" | "keywords"> & { points?: readonly string[] },
  extra = "",
) => ({
  href: `#${t.id}`,
  title: t.title,
  summary: t.summary,
  keywords: t.keywords,
  text: [...(t.points ?? []), extra].join(" "),
  section: helpSections.find((s) => s.id === section)!.title as string,
});

export type HelpSearchEntry = ReturnType<typeof entry>;

/** Every topic on the page, ready to search. Guides are added from the database. */
export const helpSearchEntries: readonly HelpSearchEntry[] = [
  ...checklist.map((t) => entry("before-you-travel", t)),
  entry(
    "airport-and-flight",
    cabinOrHold,
    cabinOrHold.columns.flatMap((c) => [c.title, ...c.items]).join(" "),
  ),
  ...Object.values(flightTopics).map((t) => entry("airport-and-flight", t)),
  entry("airport-and-flight", delayedBag),
  ...Object.values(customsTopics).map((t) => entry("customs", t)),
  ...tips.map((t) => entry("smart-travel", t)),
  entry(
    "using-passengerparcel",
    listingTopic,
    listingTopic.notes.map((n) => `${n.field} ${n.body}`).join(" "),
  ),
  ...Object.values(guidanceTopics).map((t) => entry("using-passengerparcel", t)),
  ...officialSources.map((s) =>
    entry("official-sources", s, s.links.map((l) => l.label).join(" ")),
  ),
];
