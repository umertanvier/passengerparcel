import type { EmergencyService } from "@/lib/help";

/**
 * Emergency numbers checked against the official source named on each entry.
 * Every one was read on its source page on VERIFIED_ON; numbers that couldn't
 * be confirmed there were left out rather than filled in from memory.
 *
 * loadVerifiedNumbers() (service.ts) publishes them once. After that they
 * belong to staff, who edit them in Admin → Travel Help. To ship a newly
 * checked list, update the entries and VERIFIED_ON together.
 */
export const VERIFIED_ON = "2026-12-13";

export type VerifiedNumber = {
  countryCode: string;
  number: string;
  services: EmergencyService[];
  label?: string;
  notes?: string;
  sourceName: string;
  sourceUrl: string;
};

type Extra = Partial<Pick<VerifiedNumber, "label" | "notes">>;
type Entry = Omit<VerifiedNumber, "countryCode">;

const ALL: EmergencyService[] = ["police", "ambulance", "fire"];
const ALL_AND_COAST: EmergencyService[] = [...ALL, "coastguard"];

/** Entries taken from the UK government's "Getting help" page for a country. */
const fcdo =
  (slug: string) =>
  (number: string, services: EmergencyService[], extra: Extra = {}): Entry => ({
    number,
    services,
    sourceName: "UK government (FCDO) travel advice",
    sourceUrl: `https://www.gov.uk/foreign-travel-advice/${slug}/getting-help`,
    ...extra,
  });

const punjabPolice = {
  sourceName: "Punjab Police, Government of the Punjab, Pakistan",
  sourceUrl: "https://punjabpolice.gov.pk/",
};
const indiaTourism = {
  sourceName: "Incredible India, Ministry of Tourism, Government of India",
  sourceUrl: "https://www.incredibleindia.gov.in/en/emergency",
};
const ukNumbers = {
  sourceName: "GOV.UK: 999 and 112, the UK’s national emergency numbers",
  sourceUrl: "https://www.gov.uk/guidance/999-and-112-the-uks-national-emergency-numbers",
};

const pk = fcdo("pakistan");
const india = fcdo("india");
const ca = fcdo("canada");
const us = fcdo("usa");
const ae = fcdo("united-arab-emirates");
const sa = fcdo("saudi-arabia");
const de = fcdo("germany");
const fr = fcdo("france");
const gh = fcdo("ghana");
const it = fcdo("italy");
const ie = fcdo("ireland");
const my = fcdo("malaysia");
const sg = fcdo("singapore");
const za = fcdo("south-africa");
const lk = fcdo("sri-lanka");

/** In the order visitors see them. */
const BY_COUNTRY: Record<string, Entry[]> = {
  PK: [
    pk("15", ["police"]),
    pk("1122", ["ambulance", "fire"], { label: "Rescue 1122: ambulance, fire and rescue" }),
    { number: "16", services: ["fire"], label: "Fire brigade", ...punjabPolice },
    {
      number: "115",
      services: ["ambulance"],
      label: "Edhi ambulance, run by the Edhi Foundation charity",
      sourceName: "Edhi Foundation",
      sourceUrl: "https://edhi.org/",
    },
  ],
  IN: [
    india("112", ALL, { label: "English, Hindi and other languages" }),
    { number: "100", services: ["police"], ...indiaTourism },
    { number: "102", services: ["ambulance"], ...indiaTourism },
    { number: "101", services: ["fire"], ...indiaTourism },
    india("1800 11 1363", ["tourist_help"], { label: "Ministry of Tourism helpline" }),
  ],
  CA: [ca("911", ALL), ca("1 800 463 4393", ["coastguard"], { label: "Emergencies at sea" })],
  US: [
    us("911", ALL),
    {
      number: "988",
      services: ["other"],
      label: "988 Suicide & Crisis Lifeline: mental health crisis support by call or text",
      sourceName: "988 Suicide & Crisis Lifeline",
      sourceUrl: "https://988lifeline.org/",
    },
  ],
  GB: [
    { number: "999", services: ALL_AND_COAST, ...ukNumbers },
    { number: "112", services: ALL_AND_COAST, label: "Works the same as 999", ...ukNumbers },
    {
      number: "111",
      services: ["medical_advice"],
      label: "NHS 111, England: urgent medical help that isn’t life-threatening",
      sourceName: "NHS: when to use 111",
      sourceUrl:
        "https://www.nhs.uk/nhs-services/urgent-and-emergency-care-services/when-to-use-111/",
    },
  ],
  AE: [ae("999", ["police"]), ae("998", ["ambulance"]), ae("997", ["fire"])],
  SA: [sa("911", ALL), sa("112", ALL, { label: "If you don’t have a Saudi SIM card" })],
  QA: [fcdo("qatar")("999", ALL)],
  TR: [fcdo("turkey")("112", ALL)],
  BD: [fcdo("bangladesh")("999", ALL)],
  LK: [
    lk("119", ["police"]),
    lk("118", ["police"]),
    lk("1990", ["ambulance"]),
    lk("011 2691111", ["ambulance"]),
    lk("111", ["fire"], { label: "Fire and rescue" }),
    lk("011 2421052", ["tourist_help"], { label: "Tourist police" }),
  ],
  FR: [
    fr("112", ALL),
    fr("17", ["police"]),
    fr("15", ["ambulance"]),
    fr("18", ["fire"]),
    fr("114", ["other"], { label: "Emergency contact for deaf and hard of hearing people" }),
  ],
  DE: [de("110", ["police"]), de("112", ["ambulance", "fire"])],
  IT: [it("112", ["police"]), it("118", ["ambulance"]), it("115", ["fire"])],
  ES: [fcdo("spain")("112", ALL)],
  NL: [fcdo("netherlands")("112", ALL)],
  IE: [ie("112", ALL), ie("999", ALL, { label: "Works the same as 112" })],
  AU: [fcdo("australia")("000", ALL)],
  NZ: [fcdo("new-zealand")("111", ALL)],
  SG: [sg("999", ["police"]), sg("995", ["ambulance", "fire"])],
  MY: [
    my("999", ["police", "ambulance"]),
    my("994", ["fire"]),
    my("112", ["ambulance"], { label: "From a mobile phone" }),
  ],
  ZA: [
    za("112", ALL, { label: "From a mobile phone" }),
    za("10111", ["police"]),
    za("10177", ["ambulance", "fire"], {
      notes: "Some areas have their own numbers too. Ask your hotel or host when you arrive.",
    }),
  ],
  KE: [fcdo("kenya")("999", ALL)],
  GH: [
    gh("112", ALL_AND_COAST, { label: "Also mountain rescue" }),
    gh("999", ALL_AND_COAST, { label: "Also mountain rescue" }),
    gh("192", ["police"]),
  ],
  NG: [
    fcdo("nigeria")("112", ALL, {
      notes:
        "The source says there is no national ambulance service and hospital ambulances are very limited, so you may need local advice or your own transport.",
    }),
  ],
};

export const VERIFIED_NUMBERS: VerifiedNumber[] = Object.entries(BY_COUNTRY).flatMap(
  ([countryCode, entries]) => entries.map((e) => ({ countryCode, ...e })),
);
