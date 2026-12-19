import Link from "next/link";
import { LegalPage, legalMetadata } from "@/components/legal/legal-page";
import { TermsList } from "@/components/legal/terms-elements";
import {
  Panel,
  PanelBand,
  PanelLinks,
  PanelRoute,
  PanelSplit,
} from "@/components/legal/terms-panels";
import { brand } from "@/config/brand.config";

export const metadata = legalMetadata("user-responsibilities");

export default function UserResponsibilitiesPage() {
  return (
    <LegalPage
      slug="user-responsibilities"
      intro="Two people make an arrangement: one travels, one has something to send. This sets out what each of them must check and do."
      related={["prohibited-items", "listing-rules", "disclaimer", "disputes"]}
      sections={[
        {
          id: "everyone",
          title: "Everyone",
          lead: `You are responsible for what you publish, what you say and what you agree to through ${brand.name}.`,
          body: (
            <TermsList>
              <li>Give true information about yourself, your journey and any goods.</li>
              <li>
                Follow the law in every country on the journey, including countries you only pass
                through.
              </li>
              <li>Decide for yourself whether to trust someone. Meet in a busy public place.</li>
              <li>Keep a written record of what you agreed.</li>
              <li>Keep your account and login details to yourself.</li>
            </TermsList>
          ),
        },
        {
          id: "travellers",
          title: "If you are travelling",
          lead: "Airlines and customs treat everything in your luggage as yours. If something in it is illegal, you are the person who will be stopped.",
          body: (
            <>
              <Panel statement="If you have not seen inside it, do not carry it.">
                <PanelRoute
                  steps={[
                    {
                      title: "Ask",
                      body: "What is it, who owns it, what is it worth and who will collect it?",
                    },
                    {
                      title: "Inspect",
                      body: "Open it and check it yourself. Refuse sealed parcels.",
                    },
                    {
                      title: "Declare",
                      body: "Tell customs about it where the rules require, and answer honestly.",
                    },
                  ]}
                />
                <PanelBand title="You can always say no">
                  You may refuse an item at any point, even at the airport, if anything about it
                  worries you.
                </PanelBand>
              </Panel>
              <TermsList>
                <li>Publish only a journey you really intend to take.</li>
                <li>
                  Check your airline’s rules first. Some airlines do not allow passengers to carry
                  goods for other people or to share their allowance.
                </li>
                <li>Stay within your own baggage allowance and weight limits.</li>
                <li>
                  If airline or security staff ask whether you packed your bag yourself, or carry
                  anything for someone else, tell them the truth.
                </li>
                <li>Update or remove your listing if your plans change.</li>
              </TermsList>
            </>
          ),
        },
        {
          id: "enquirers",
          title: "If you want something carried",
          lead: "The goods are yours, so you must know exactly what they are and be allowed to send them. If you post a parcel request, everything in it must match what you hand over.",
          body: (
            <Panel statement="Show the traveller everything, and hide nothing.">
              <PanelSplit
                yes={{
                  title: "You must",
                  items: [
                    "Own the goods, or have the owner’s permission to send them",
                    "Describe the contents, quantity and value truthfully",
                    "Hand the goods over open, so they can be checked",
                    "Provide receipts, permits or prescriptions that customs may ask for",
                    "Agree who pays any duties, taxes or airline charges",
                  ],
                }}
                no={{
                  title: "You must not",
                  items: [
                    "Ask anyone to carry a sealed or unknown package",
                    "Understate the value of goods",
                    "Ask a traveller to mislead an airline or customs officer",
                    "Request anything on the prohibited list",
                  ],
                }}
              />
              <PanelLinks
                links={[{ href: "/legal/prohibited-items", label: "See what is prohibited" }]}
              />
            </Panel>
          ),
        },
        {
          id: "customs",
          title: "Customs, duties and permits",
          lead: "Goods carried for someone else usually do not count towards a traveller’s personal duty-free allowance.",
          body: (
            <>
              <p>
                Check the rules with the customs authority of the country you leave and the country
                you arrive in before you agree to anything. Duties, taxes, import permits, export
                licences and penalties are for the two of you to settle. We do not collect them,
                calculate them or pay them.
              </p>
              <p>
                The <Link href="/help#customs">customs section of our Travel Help Centre</Link>{" "}
                explains the basics and links to official sources. It is general information, not
                advice about your goods.
              </p>
            </>
          ),
        },
        {
          id: "ownership",
          title: "Ownership, loss and damage",
          lead: "Goods stay the property of their owner. Agree before the journey what happens if they are lost, damaged, delayed or seized.",
          body: (
            <p>
              {brand.name} provides no insurance for goods, baggage or journeys. Airline and travel
              insurance often excludes goods carried for other people, so check your own policy.
            </p>
          ),
        },
        {
          id: "fraud",
          title: "Protecting yourself from fraud",
          lead: "We will never ask for your password, a one-time code or a payment outside the website.",
          body: (
            <>
              <TermsList>
                <li>Do not pay in advance by gift card, cryptocurrency or money transfer.</li>
                <li>Be careful if someone is in a hurry or will not let you look inside.</li>
                <li>Do not share passport or ticket photos with people you have not met.</li>
              </TermsList>
              <p>
                If something seems wrong, stop and{" "}
                <Link href="/contact?topic=report">report it to us</Link>. If you think a crime has
                been committed, contact the police as well.
              </p>
            </>
          ),
        },
      ]}
    />
  );
}
