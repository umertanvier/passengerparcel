import Link from "next/link";
import {
  BanIcon,
  CopyXIcon,
  FlameIcon,
  LandmarkIcon,
  LeafIcon,
  PackageXIcon,
  PillIcon,
  StampIcon,
  SwordsIcon,
} from "lucide-react";
import { LegalPage, legalMetadata } from "@/components/legal/legal-page";
import { TermsList } from "@/components/legal/terms-elements";
import { Panel, PanelBand, PanelLinks, PanelPoints } from "@/components/legal/terms-panels";
import { brand } from "@/config/brand.config";

export const metadata = legalMetadata("prohibited-items");

export default function ProhibitedItemsPage() {
  return (
    <LegalPage
      slug="prohibited-items"
      intro="None of these may be listed, requested or carried through an arrangement made here, on any route and at any price."
      related={["user-responsibilities", "acceptable-use", "listing-rules", "disclaimer"]}
      sections={[
        {
          id: "never",
          title: "Never allowed",
          lead: "Listings, parcel requests, messages and arrangements must not involve any of the following.",
          body: (
            <Panel statement="If it is illegal, dangerous or unknown, it does not travel.">
              <PanelPoints
                points={[
                  {
                    icon: BanIcon,
                    title: "Drugs",
                    body: "Illegal drugs, controlled substances and drug paraphernalia.",
                  },
                  {
                    icon: SwordsIcon,
                    title: "Weapons",
                    body: "Weapons, ammunition, explosives, fireworks, and parts or imitations of them.",
                  },
                  {
                    icon: FlameIcon,
                    title: "Dangerous goods",
                    body: "Flammable, toxic, corrosive or radioactive materials, compressed gases, and lithium batteries that airlines restrict.",
                  },
                  {
                    icon: CopyXIcon,
                    title: "Counterfeit or stolen",
                    body: "Counterfeit, stolen or illegally obtained goods.",
                  },
                  {
                    icon: LandmarkIcon,
                    title: "Money and valuables",
                    body: "Cash, securities, precious metals or stones carried for someone else or to avoid declaring them.",
                  },
                  {
                    icon: PillIcon,
                    title: "Other people’s medicines",
                    body: "Prescription medicines for anyone except the traveller.",
                  },
                  {
                    icon: LeafIcon,
                    title: "Wildlife",
                    body: "Live animals, and protected plants or wildlife or products made from them.",
                  },
                  {
                    icon: StampIcon,
                    title: "Anything barred",
                    body: "Human remains, and anything else that customs, import or export rules prohibit.",
                  },
                  {
                    icon: PackageXIcon,
                    title: "Unknown contents",
                    body: "Any sealed package or item whose contents the traveller cannot inspect and fully understand.",
                  },
                ]}
              />
              <PanelBand title="This list is not complete">
                Every country and airline has its own rules, and some are stricter. An item missing
                from this list is not necessarily allowed.
              </PanelBand>
            </Panel>
          ),
        },
        {
          id: "check-first",
          title: "Allowed only with care",
          lead: "Some ordinary things are restricted, taxed or need paperwork in certain countries.",
          body: (
            <>
              <TermsList>
                <li>Food, drink, seeds, plants, meat and dairy products</li>
                <li>Alcohol, tobacco and vaping products</li>
                <li>Cosmetics, perfume, aerosols and other liquids</li>
                <li>Electronics, power banks and anything with a battery</li>
                <li>Antiques, art and cultural objects</li>
                <li>New goods, gifts, and more of one thing than one person would use</li>
              </TermsList>
              <p>
                Check with the airline and with customs in both countries before you agree. Being
                able to choose a route on {brand.name} does not mean an item may lawfully travel on
                it.
              </p>
            </>
          ),
        },
        {
          id: "senders",
          title: "If you are sending something",
          lead: "Senders must make sure a traveller never carries anything they don’t know about.",
          body: (
            <>
              <TermsList>
                <li>
                  Describe every item in your request. If the contents change, edit the request
                  before you hand anything over.
                </li>
                <li>
                  Hand the parcel over unsealed, so the traveller can open and check everything.
                  Never hide one item inside another.
                </li>
                <li>
                  Never split prohibited or restricted goods across several requests or travellers.
                </li>
                <li>
                  Accept the traveller’s decision if they refuse any item, at any point, without
                  needing a reason.
                </li>
              </TermsList>
              <p>
                Putting false or incomplete contents in a request is a serious breach. We may remove
                the request, suspend the account and, where appropriate, report it to the
                authorities.
              </p>
            </>
          ),
        },
        {
          id: "how-we-enforce",
          title: "How we enforce this",
          lead: "We use automated checks and human review. We cannot see or inspect any goods.",
          body: (
            <>
              <p>
                Listings and parcel requests can be held before they go live, checked again after
                they are changed, and removed after a report. We may suspend the people involved and
                report suspected crime to the authorities.
              </p>
              <Panel statement="Seen something that should not be here?">
                <PanelLinks
                  links={[
                    { href: "/contact?topic=report", label: "Report it" },
                    { href: "/help/carrying-items-for-others", label: "Advice on carrying items" },
                  ]}
                />
              </Panel>
              <p>
                If you have been handed something suspicious, do not travel with it. Tell airport
                staff or the police, and see our <Link href="/safety">safety guidelines</Link>.
              </p>
            </>
          ),
        },
      ]}
    />
  );
}
