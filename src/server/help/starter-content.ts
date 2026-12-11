import type { EmergencyService, LinkCategory } from "@/lib/help";

/**
 * Starter Travel Help content, loaded by `npm run db:seed` into empty tables.
 *
 * Emergency numbers and links are loaded as DRAFTS. They were copied from the
 * official sources named on each entry on 10 Dec 2026, but nothing is shown to
 * visitors until a content reviewer has opened the source, confirmed it and
 * pressed "Check and publish" (which records who reviewed it and when).
 *
 * Articles are general guidance written for PassengerParcel (no phone numbers, no
 * country-specific rules), so they're published straight away. Staff can edit
 * them in Admin → Travel Help.
 */

const FCDO_NAME = "UK Foreign, Commonwealth & Development Office (FCDO) travel advice";
const fcdo = (slug: string) => `https://www.gov.uk/foreign-travel-advice/${slug}`;

export type StarterNumber = {
  countryCode: string;
  number: string;
  services: EmergencyService[];
  label?: string;
  notes?: string;
  sourceName: string;
  sourceUrl: string;
};

/** FCDO travel advice page slugs for the development sample countries. */
const FCDO_SLUGS: Record<string, string> = {
  US: "usa",
  NG: "nigeria",
  PK: "pakistan",
  IN: "india",
  AE: "united-arab-emirates",
  CA: "canada",
  DE: "germany",
  FR: "france",
  KE: "kenya",
  GH: "ghana",
  BD: "bangladesh",
};

const fromFcdo = (
  countryCode: string,
  number: string,
  services: EmergencyService[],
  extra: Partial<StarterNumber> = {},
): StarterNumber => ({
  countryCode,
  number,
  services,
  sourceName: FCDO_NAME,
  sourceUrl: `${fcdo(FCDO_SLUGS[countryCode])}/getting-help`,
  ...extra,
});

export const STARTER_NUMBERS: StarterNumber[] = [
  {
    countryCode: "GB",
    number: "999",
    services: ["police", "ambulance", "fire", "coastguard"],
    sourceName: "GOV.UK: 999 and 112, the UK's national emergency numbers",
    sourceUrl: "https://www.gov.uk/guidance/999-and-112-the-uks-national-emergency-numbers",
  },
  {
    countryCode: "GB",
    number: "112",
    services: ["police", "ambulance", "fire", "coastguard"],
    label: "Works the same as 999",
    sourceName: "GOV.UK: 999 and 112, the UK's national emergency numbers",
    sourceUrl: "https://www.gov.uk/guidance/999-and-112-the-uks-national-emergency-numbers",
  },
  {
    countryCode: "GB",
    number: "111",
    services: ["medical_advice"],
    label: "NHS 111, England. Urgent medical help that isn't life-threatening",
    sourceName: "NHS: when to use 111",
    sourceUrl:
      "https://www.nhs.uk/nhs-services/urgent-and-emergency-care-services/when-to-use-111/",
  },
  fromFcdo("US", "911", ["police", "ambulance", "fire"]),
  fromFcdo("CA", "911", ["police", "ambulance", "fire"]),
  fromFcdo("CA", "1 800 463 4393", ["coastguard"], { label: "Maritime emergencies" }),
  fromFcdo("FR", "112", ["police", "ambulance", "fire"]),
  fromFcdo("FR", "15", ["ambulance"]),
  fromFcdo("FR", "18", ["fire"]),
  fromFcdo("FR", "17", ["police"]),
  fromFcdo("FR", "114", ["other"], {
    label: "Deaf and hard of hearing: SMS, chat, video and fax",
  }),
  fromFcdo("DE", "112", ["ambulance", "fire"]),
  fromFcdo("DE", "110", ["police"]),
  fromFcdo("GH", "999", ["police", "ambulance", "fire", "coastguard"], {
    label: "Also mountain rescue",
  }),
  fromFcdo("GH", "112", ["police", "ambulance", "fire", "coastguard"], {
    label: "Also mountain rescue",
  }),
  fromFcdo("GH", "192", ["police"]),
  fromFcdo("IN", "112", ["police", "ambulance", "fire"], {
    label: "English, Hindi and other languages",
  }),
  fromFcdo("IN", "1800 11 1363", ["tourist_help"], {
    label: "Ministry of Tourism helpline",
  }),
  fromFcdo("KE", "999", ["police", "ambulance", "fire"]),
  fromFcdo("NG", "112", ["police", "ambulance", "fire"], {
    notes:
      "The source says there is no national ambulance service and hospital ambulances are very limited, so you may need local advice or your own transport.",
  }),
  fromFcdo("PK", "1122", ["ambulance", "fire"]),
  fromFcdo("PK", "15", ["police"]),
  fromFcdo("AE", "999", ["police"]),
  fromFcdo("AE", "998", ["ambulance"]),
  fromFcdo("AE", "997", ["fire"]),
  fromFcdo("BD", "999", ["police", "ambulance", "fire"]),
];

export type StarterLink = {
  countryCode: string | null;
  category: LinkCategory;
  title: string;
  url: string;
  description?: string;
};

export const STARTER_LINKS: StarterLink[] = [
  {
    countryCode: null,
    category: "travel_advice",
    title: "UK government travel advice (all countries)",
    url: "https://www.gov.uk/foreign-travel-advice",
    description: "Safety, entry requirements and local laws, country by country.",
  },
  {
    countryCode: null,
    category: "embassy",
    title: "British embassies and consulates",
    url: "https://www.gov.uk/world/embassies",
    description: "For British nationals who need consular help abroad.",
  },
  {
    countryCode: null,
    category: "travel_advice",
    title: "US Department of State travel advisories",
    url: "https://travel.state.gov/content/travel/en/traveladvisories/traveladvisories.html",
    description: "For US citizens. Includes embassy contacts for each country.",
  },
  {
    countryCode: null,
    category: "travel_advice",
    title: "Government of Canada travel advice and advisories",
    url: "https://travel.gc.ca/travelling/advisories",
    description: "For Canadian travellers. Includes embassy contacts for each country.",
  },
  ...Object.entries(FCDO_SLUGS).flatMap(([countryCode, slug]): StarterLink[] => [
    {
      countryCode,
      category: "travel_advice",
      title: "UK government travel advice",
      url: fcdo(slug),
      description: "Safety and security, local laws, health and getting help.",
    },
    {
      countryCode,
      category: "entry_requirements",
      title: "Entry requirements (UK government)",
      url: `${fcdo(slug)}/entry-requirements`,
      description:
        "Written for British passport holders. Check with the country's embassy for other passports.",
    },
  ]),
];

export type StarterArticle = { slug: string; title: string; summary: string; body: string };

export const STARTER_ARTICLES: StarterArticle[] = [
  {
    slug: "in-an-emergency",
    title: "In an emergency abroad",
    summary: "What to do first, who to call and how your embassy can help.",
    body: `> PassengerParcel does not dispatch emergency services or provide real-time emergency response. If someone is in danger, call the local emergency number straight away.

## First steps
- Call the local emergency number for the country you're in. Numbers differ between countries: check our [country pages](/help#countries) or an official government source before you travel.
- Say where you are as precisely as you can: address, landmark, terminal or gate.
- Stay on the line and follow the operator's instructions.

## After the emergency
- Contact your travel insurer's 24-hour assistance line as soon as you can. Many insurers need to approve treatment or travel changes first.
- If you've been the victim of a crime, report it to the local police and ask for a written report. Insurers usually need one.
- Tell someone at home where you are and what has happened.

## Your embassy or consulate
Your country's embassy or consulate can usually help with lost or stolen passports, contact with family, lists of local lawyers and doctors, and support if you're arrested or in hospital. They can't pay your bills, get you out of prison or give legal advice. Find yours on your own government's website.`,
  },
  {
    slug: "pre-flight-checklist",
    title: "Pre-flight checklist",
    summary: "Baggage rules, timings and the things that are easy to forget.",
    body: `## A week before
- Check your airline's baggage allowance, and the rules for liquids, batteries, power banks and restricted items.
- Check your destination's official travel advice and entry requirements.
- Make sure your travel insurance covers the whole trip.
- Share your itinerary with someone at home.

## The day before
- Check in online if you can and confirm the terminal.
- Charge your phone and power bank (power banks go in hand luggage).
- Pack essential medicines, valuables and documents in your hand luggage.

## At the airport
- Allow plenty of time for check-in and security, especially on international flights.
- Never carry a bag or package for someone else unless you know exactly what's inside. Read [carrying items for others](/help/carrying-items-for-others).`,
  },
  {
    slug: "travel-document-checklist",
    title: "Travel document checklist",
    summary: "Passports, visas and copies: what to check before you go.",
    body: `- **Passport** valid for your whole trip. Some countries require it to be valid for several months after you arrive, and to have blank pages.
- **Visa or electronic travel authorisation**, if your destination or any transit country requires one.
- **Booking confirmations**: flights, accommodation and onward travel.
- **Travel insurance** policy number and the insurer's emergency assistance number.
- **Copies** of your passport and key documents, stored separately from the originals and somewhere you can reach online.
- **Emergency contacts** written down, not only saved on your phone.

> Entry rules change. Check them with the official government source or the embassy of the country you're visiting, not just with your airline or a travel agent.`,
  },
  {
    slug: "lost-or-delayed-baggage",
    title: "Lost or delayed baggage",
    summary: "How to report a missing bag and what to keep for a claim.",
    body: `## At the airport
- Report it at your airline's baggage service desk before you leave the arrivals hall if you can.
- Get a written report with a reference number. Keep your boarding pass and bag tags.
- Ask how you'll be updated and how the bag will be delivered when it's found.

## Afterwards
- Keep receipts for essential purchases such as toiletries and clothes. Your airline or insurer may reimburse reasonable costs.
- Check your airline's deadline for a written claim. For delayed and damaged bags it can be a matter of days.
- If your airline doesn't resolve it, your travel insurance or card provider may help.`,
  },
  {
    slug: "airline-and-airport-help",
    title: "Airline and airport help",
    summary: "Delays, cancellations and getting help at the airport.",
    body: `## Delays and cancellations
- Speak to your airline first, at the desk or through its official app or website. Only use contact details from the airline's own website.
- Ask what they'll provide while you wait (meals, accommodation) and keep receipts.
- Passenger rights depend on where you fly from and on the airline. Check your airline's conditions of carriage and the aviation regulator for the country you departed from.

## At the airport
- Use the airport's official information desks, website or app for terminal, transfer and transport information.
- Ask for special assistance through your airline before you travel if you need it.

> Be wary of people offering to "help" with check-in, excess baggage or carrying items. Only deal with airline and airport staff.`,
  },
  {
    slug: "travel-safety",
    title: "Travel safety",
    summary: "Everyday precautions for travelling and meeting people.",
    body: `- Read the official travel advice for your destination, including local laws and customs.
- Keep your passport, money and phone separate, and carry a copy of your passport.
- Use licensed taxis or ride-hailing apps, and share your journey with someone you trust.
- Be cautious with people you've met online. Meet in busy public places and tell someone where you're going.
- Never pay deposits by gift card, money transfer or cryptocurrency to someone you haven't met. These are common scams.

> If you feel unsafe, move to a public place and contact the local police.`,
  },
  {
    slug: "carrying-items-for-others",
    title: "Carrying items for others",
    summary: "What to check before you agree to carry anything in your luggage.",
    body: `> You are responsible for everything in your luggage. PassengerParcel doesn't inspect, handle or carry anyone's goods.

## Before you agree
- Check your airline's rules. Some airlines restrict carrying goods for other people.
- Check customs rules for both countries, including limits, duties and items that must be declared.
- Read our [prohibited items policy](/legal/prohibited-content). Never carry cash for others, weapons, drugs, medicines without paperwork or anything you're unsure about.

## When you receive the item
- Inspect the contents yourself. Never accept a sealed package or a bag you can't check.
- Refuse anything if you're uncomfortable, even at the last minute.
- Keep a record of what you're carrying and who gave it to you.

## At customs
- Declare goods where required and answer officials honestly. If you're asked whether you're carrying anything for someone else, say so.`,
  },
  {
    slug: "entry-customs-and-travel-advice",
    title: "Entry, customs and travel advice",
    summary: "Where to find official, up-to-date rules for your destination.",
    body: `## Entry requirements
Visa, passport validity and health entry rules depend on your nationality and change often. Check the official government website or embassy of the country you're visiting, and your own government's travel advice.

## Customs
- Each country sets its own duty-free allowances and lists of prohibited and restricted goods.
- Food, plants, medicines and large amounts of cash commonly need to be declared.
- If you're unsure, declare it. Penalties for failing to declare can be severe.

## Travel advice
Your government's travel advice covers safety, local laws, health and how to get help. Our [country pages](/help#countries) link to the official sources we've reviewed.`,
  },
  {
    slug: "travel-insurance",
    title: "Travel insurance",
    summary: "What good cover includes and what to check in the small print.",
    body: `- Check that cover includes medical treatment and emergency repatriation at your destination, for the whole trip.
- Read the exclusions, especially for pre-existing conditions, activities and travel against official advice.
- Check the cover for baggage, delays and cancellations, and the excess you'd pay.
- Save your insurer's 24-hour emergency assistance number and your policy number before you travel.

> This is general information, not financial advice. Compare policies and read the policy wording before you buy.`,
  },
];
