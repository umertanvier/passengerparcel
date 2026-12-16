import type { Metadata } from "next";
import Link from "next/link";
import { GuidePage, GuideTable, Source } from "@/components/guides/guide-page";
import { guides } from "@/content/guides";
import { pageMetadata } from "@/lib/seo";

const guide = guides.airlineRules;
export const metadata: Metadata = pageMetadata(guide);

/** One row per airline. Paraphrased from each airline's own published conditions. */
const airlines: { name: string; says: string; where: string; url: string }[] = [
  {
    name: "Emirates",
    says: "Don’t accept items from anyone else, and you shouldn’t travel with baggage a third party gave you.",
    where: "Articles 8.11.2 and 8.11.3",
    url: "https://c.ekstatic.net/ecl/documents/conditions-of-carriage/CO/English/conditions-of-carriage.pdf",
  },
  {
    name: "Air Arabia",
    says: "You agree not to accept items from any other person, or travel with baggage entrusted to you by someone else.",
    where: "Article 11",
    url: "https://www.airarabia.com/en/about-us/conditions-of-carriage",
  },
  {
    name: "KLM",
    says: "You agree not to accept items from any other person, or travel with baggage entrusted to you by someone else.",
    where: "Article 10.1.1",
    url: "https://img.static-kl.com/m/1e22f26ffcab499c/original/EN-General-Conditions-of-Carriage.pdf",
  },
  {
    name: "Gulf Air",
    says: "You may not carry baggage that isn’t your own, or that belongs to another passenger.",
    where: "Article 8.6.5",
    url: "https://www.gulfair.com/en/transparency/conditions-of-carriage",
  },
  {
    name: "Qatar Airways",
    says: "Refuse packages or objects from people you don’t know. Baggage means your own personal property.",
    where: "Articles 1 and 9 (1.7)",
    url: "https://www.qatarairways.com/content/dam/documents/legal/conditions-of-carriage.pdf",
  },
  {
    name: "Turkish Airlines",
    says: "Baggage means clothes and personal effects belonging to the passenger. Anything else isn’t accepted as baggage.",
    where: "Articles 1 and 9.1.1",
    url: "https://cdn.turkishairlines.com/m/431489c2f9a3b825/original/General-conditions-of-carriage-Turkish-Airlines-1.pdf",
  },
  {
    name: "Air Canada",
    says: "Baggage means a passenger’s personal property for the trip (wording from its domestic tariff). We didn’t find a clause about other people’s items.",
    where: "Definitions",
    url: "https://www.aircanada.com/content/dam/aircanada/portal/documents/PDF/en/ac_domestic_tariff_en.pdf",
  },
];

export default function Page() {
  return (
    <GuidePage
      guide={guide}
      intro="Often not. Several airlines tell passengers in writing not to accept items from other people. If yours does, don’t offer space on that flight."
    >
      <h2>What each airline says</h2>
      <p>
        These are short summaries of the airlines’ published conditions of carriage. Open the link
        for your airline and read the current wording, because the contract on your ticket is the
        one that counts.
      </p>
      <GuideTable
        caption="What airlines say about carrying items for other people"
        head={["Airline", "What its conditions say", "Where to look"]}
        rows={airlines.map((a) => [
          a.name,
          a.says,
          <Source key={a.url} href={a.url}>
            {a.where}
          </Source>,
        ])}
      />
      <p>
        We haven’t confirmed the current wording for <strong>PIA</strong> or <strong>Saudia</strong>
        . Ask the airline before you agree to carry anything.
      </p>

      <h2>How to check your own airline</h2>
      <ol>
        <li>Search for the airline’s name with “conditions of carriage”.</li>
        <li>Find the definition of “baggage”. Many say it means your personal property.</li>
        <li>Search the page for “another person”, “third party” and “entrusted”.</li>
        <li>On a trip with two airlines, check both. Their rules can differ.</li>
        <li>If it isn’t clear, ask the airline in writing and keep the reply.</li>
      </ol>

      <h2>What border agencies say</h2>
      <p>
        Airline rules are only half of it.{" "}
        <Source href="https://www.cbsa-asfc.gc.ca/security-securite/smuggling-trafic-eng.html">
          Canada’s border agency
        </Source>{" "}
        tells travellers never to carry a gift, package or luggage for anyone across a border, and
        says the person carrying it is responsible for what’s inside.{" "}
        <Source href="https://travel.gc.ca/en/travelling/health-safety/drug-smuggling">
          The Government of Canada’s travel advice
        </Source>{" "}
        explains how people are tricked into carrying drugs.
      </p>

      <h2>If your airline does allow it</h2>
      <ul>
        <li>Open every item and check it yourself. Never take anything sealed.</li>
        <li>Know who it belongs to, what it is and what it’s worth.</li>
        <li>Check customs rules at both ends and at any stopover.</li>
        <li>
          If staff ask whether you’re carrying something for another person, tell them the truth.
        </li>
        <li>Say no if anything feels wrong, even at the airport.</li>
      </ul>
      <p>
        See our <Link href="/safety">safety guidelines</Link> and the{" "}
        <Link href="/legal/prohibited-items">list of prohibited items</Link>.
      </p>
    </GuidePage>
  );
}
