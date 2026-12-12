import type { Metadata } from "next";
import Link from "next/link";
import {
  ArrowDownToLineIcon,
  ArrowUpToLineIcon,
  BellRingIcon,
  CopyXIcon,
  FileTextIcon,
  FlagIcon,
  HandshakeIcon,
  LandmarkIcon,
  LockKeyholeIcon,
  LuggageIcon,
  PackageSearchIcon,
  PencilLineIcon,
  ReceiptTextIcon,
  ScanSearchIcon,
  SearchIcon,
  ShieldXIcon,
  StampIcon,
  TriangleAlertIcon,
  UmbrellaIcon,
  UserCheckIcon,
  UserXIcon,
  UsersIcon,
} from "lucide-react";
import { brand } from "@/config/brand.config";
import { env } from "@/env";
import { TermsContents } from "@/components/legal/terms-contents";
import { RelatedPolicies, TermsList, TermsSection } from "@/components/legal/terms-elements";
import { TermsHero } from "@/components/legal/terms-hero";
import {
  ConnectionDiagram,
  Panel,
  PanelBand,
  PanelLinks,
  PanelPoints,
  PanelRoute,
  PanelSplit,
  PanelSum,
} from "@/components/legal/terms-panels";
import { formatFreeUntil, parseFreeUntil } from "@/lib/launch-offer";

const description = `The terms that apply when you use ${brand.name}: our role as a listing and discovery platform, the listing fee, your responsibilities and ours.`;

export const metadata: Metadata = {
  title: "Terms of Service",
  description,
  alternates: { canonical: "/legal/terms" },
  openGraph: {
    type: "website",
    siteName: brand.name,
    title: `Terms of Service · ${brand.name}`,
    description,
    url: "/legal/terms",
  },
};

/** Change these whenever the wording changes. */
const EFFECTIVE = { iso: "2026-12-12", label: "12 December 2026" };
const UPDATED = { iso: "2026-12-12", label: "12 December 2026" };

const SECTIONS = [
  { id: "who-we-are", title: "Who we are" },
  { id: "the-service", title: "What the service is" },
  { id: "your-account", title: "Your account" },
  { id: "listings", title: "Listings" },
  { id: "prohibited-items", title: "Prohibited items and compliance" },
  { id: "fees", title: "Fees and refunds" },
  { id: "contact-details", title: "Contact details and messages" },
  { id: "arrangements", title: "Arrangements between users" },
  { id: "moderation", title: "Moderation and restrictions" },
  { id: "liability", title: "Responsibility and liability" },
  { id: "changes", title: "Changes and contact" },
] as const;

/** Number, id and title of a section, so the contents and headings can't drift apart. */
function section(id: (typeof SECTIONS)[number]["id"]) {
  const i = SECTIONS.findIndex((s) => s.id === id);
  return { index: i + 1, ...SECTIONS[i] };
}

export default function TermsPage() {
  const freeUntil = parseFreeUntil(env.FREE_LISTINGS_UNTIL);

  return (
    <div data-smooth-anchors className="bg-[#fbfaf7]">
      <TermsHero effective={EFFECTIVE} updated={UPDATED} sections={SECTIONS.length} />

      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:grid lg:grid-cols-[15.5rem_minmax(0,1fr)] lg:gap-x-16 lg:px-8">
        <TermsContents sections={SECTIONS} />

        <div className="min-w-0">
          <TermsSection
            {...section("who-we-are")}
            lead={`${brand.name} (“we”, “us”) operates a website for publishing, searching and discovering travel-related listings.`}
          >
            <Panel statement="These terms are an agreement between you and us.">
              <PanelPoints
                points={[
                  {
                    icon: LuggageIcon,
                    title: "Traveller",
                    body: "Someone who publishes a listing for spare luggage capacity on a journey they are taking.",
                  },
                  {
                    icon: SearchIcon,
                    title: "Enquirer",
                    body: "Someone who searches listings or contacts a traveller.",
                  },
                  {
                    icon: HandshakeIcon,
                    title: "Arrangement",
                    body: "Anything users agree between themselves.",
                  },
                ]}
              />
            </Panel>
            <p>
              They apply whenever you visit {brand.name}, create an account, publish a listing or
              contact another user. If you do not agree to them, please do not use the service.
            </p>
          </TermsSection>

          <TermsSection
            {...section("the-service")}
            lead="We provide listing and discovery technology only. Travellers publish available luggage space. Other people find it and contact them."
          >
            <Panel
              statement={`${brand.name} connects people through technology. We do not transport, receive or deliver luggage or goods.`}
            >
              <ConnectionDiagram />
              <PanelSplit
                yes={{
                  title: "What we do",
                  items: [
                    "Publish travellers’ listings",
                    "Help people search by route, date, space and price",
                    "Show the contact methods a traveller has chosen",
                    "Provide website messaging, alerts and reporting tools",
                  ],
                }}
                no={{
                  title: "What we do not do",
                  items: [
                    "Receive, inspect, store, carry or deliver goods or baggage",
                    "Arrange or guarantee transport",
                    "Take part in any arrangement between users",
                    "Hold or transfer money between users",
                  ],
                }}
              />
            </Panel>
            <p>
              We are not an airline, courier, freight forwarder, customs broker or travel agent.
              Using {brand.name} does not create a transport, shipping or delivery contract with us.
            </p>
            <p>
              We do not promise that a listing will receive enquiries, that a traveller will reply,
              or that an arrangement will be agreed or completed. The service may sometimes be
              interrupted, changed or unavailable.
            </p>
          </TermsSection>

          <TermsSection
            {...section("your-account")}
            lead="You need an account to publish a listing. You are responsible for keeping it accurate and secure."
          >
            <Panel statement="You are responsible for activity on your account.">
              <PanelPoints
                points={[
                  {
                    icon: UserCheckIcon,
                    body: "You must be legally able to enter into an agreement with us.",
                  },
                  {
                    icon: PencilLineIcon,
                    body: "You must give accurate information and keep it up to date.",
                  },
                  { icon: LockKeyholeIcon, body: "You must keep your login details secure." },
                  {
                    icon: BellRingIcon,
                    body: "Tell us promptly if you think someone else has used your account.",
                  },
                ]}
              />
              <PanelBand title="What verification means">
                Email or phone verification shows only that someone could access that email address
                or phone number when it was verified. It does not verify a person’s identity or
                their journey.
              </PanelBand>
            </Panel>
            <p>You can delete your account from your account security page.</p>
          </TermsSection>

          <TermsSection
            {...section("listings")}
            lead="A listing must describe a real journey that you intend to take, and describe it accurately."
          >
            <p>When you publish a listing, you confirm that:</p>
            <TermsList>
              <li>the route, dates, available space and price are genuine;</li>
              <li>offering the space is allowed under your airline’s rules;</li>
              <li>the listing follows these terms and our Prohibited Content policy.</li>
            </TermsList>
            <Panel statement="A different journey needs a new listing.">
              <PanelRoute
                steps={[
                  {
                    title: "Published",
                    body: "Your listing goes live. Some are checked first.",
                  },
                  {
                    title: "Live",
                    body: "You can pause it or remove it yourself at any time.",
                  },
                  {
                    title: "Expired",
                    body: "It expires automatically after the departure date.",
                  },
                ]}
              />
              <PanelSplit
                yes={{
                  title: "You can correct after publishing",
                  items: ["Description", "Airline", "Contact methods and similar details"],
                }}
                no={{
                  title: "You cannot change once paid for or published",
                  items: ["Route", "Departure date", "Available space", "Price or currency"],
                }}
              />
            </Panel>
          </TermsSection>

          <TermsSection
            {...section("prohibited-items")}
            lead="You must follow all applicable laws, customs and import/export rules, and airline rules, in every country involved in a journey."
          >
            <Panel statement="Listings, messages and arrangements must follow our Prohibited Content policy.">
              <PanelPoints
                points={[
                  {
                    icon: TriangleAlertIcon,
                    title: "Dangerous or illegal",
                    body: "No illegal drugs, weapons, explosives or dangerous goods.",
                  },
                  {
                    icon: CopyXIcon,
                    title: "Counterfeit or stolen",
                    body: "No counterfeit, stolen or illegally obtained goods.",
                  },
                  {
                    icon: StampIcon,
                    title: "Barred by customs",
                    body: "Nothing prohibited by customs or import/export rules.",
                  },
                  {
                    icon: PackageSearchIcon,
                    title: "Unknown contents",
                    body: "No item whose contents the traveller cannot inspect and fully understand.",
                  },
                  {
                    icon: ShieldXIcon,
                    title: "Avoiding the rules",
                    body: `Do not use ${brand.name} to avoid airline baggage fees, customs duties, inspections or security procedures.`,
                  },
                ]}
              />
              <PanelLinks
                links={[
                  {
                    href: "/legal/prohibited-content",
                    label: "Read the Prohibited Content policy",
                  },
                ]}
              />
            </Panel>
            <p>
              The full policy applies, not only these examples. A route being available on{" "}
              {brand.name} does not mean that a particular item may lawfully be carried on it. Check
              with the airline and the customs authorities before you agree to anything.
            </p>
          </TermsSection>

          <TermsSection
            {...section("fees")}
            lead="Travellers pay a one-off platform fee to publish a listing. It is 2% of the listing value, subject to a minimum and a maximum."
          >
            <Panel statement="The listing value is the available space multiplied by the price per kilogram.">
              <PanelSum
                caption="Example: 20 kg offered at US$40 per kg"
                value="US$800"
                percent="2%"
                fee="US$16"
              />
              <PanelPoints
                points={[
                  {
                    icon: ArrowDownToLineIcon,
                    title: "Minimum US$2",
                    body: "If 2% comes to less than the minimum, the minimum applies.",
                  },
                  {
                    icon: ArrowUpToLineIcon,
                    title: "Maximum US$25",
                    body: "If it comes to more than the maximum, the maximum applies.",
                  },
                ]}
              />
              {freeUntil && (
                <PanelBand title="Free during our launch">
                  No listing fee applies to listings published up to the end of{" "}
                  {formatFreeUntil(freeUntil)} (UTC).
                </PanelBand>
              )}
            </Panel>
            <p>
              The fee is based on what the traveller offers, not on what users later agree or pay
              each other. The minimum and maximum shown are those for listings priced in US dollars
              at the effective date of these terms.
            </p>
            <TermsList>
              <li>
                <strong>Currency.</strong> The fee is charged in the listing’s currency. When a fee
                applies, a listing can only be published in a currency we accept for payment.
              </li>
              <li>
                <strong>When you see it.</strong> We show the full calculation and the exact amount
                before you pay.
              </li>
              <li>
                <strong>When you pay it.</strong> You pay once, before the listing is published,
                through a third-party payment provider. We never see or store your card details.
              </li>
              <li>
                <strong>What it covers.</strong> It pays for publishing the listing until its
                departure date. It is not a payment for carrying anything.
              </li>
            </TermsList>
            <p>
              We do not charge people to search listings or contact travellers, and we take no
              commission on arrangements between users.
            </p>
            <Panel statement="If we reject a listing in review before it has ever been live, we refund its listing fee in full.">
              <PanelSplit
                yes={{
                  title: "Refunded in full",
                  items: ["We reject the listing in review before it has ever been live"],
                }}
                no={{
                  title: "Not refunded",
                  items: [
                    "You remove the listing yourself",
                    "The listing expires",
                    "We remove it for breaking our rules after it has been live",
                  ],
                }}
              />
              <PanelBand title="Your refund rights">
                This does not affect any refund or cancellation right you have by law.
              </PanelBand>
            </Panel>
          </TermsSection>

          <TermsSection
            {...section("contact-details")}
            lead="You choose which contact methods are shown on your listing, and you must consent to each one."
          >
            <Panel statement="Use another person’s contact details only for enquiries about their listing.">
              <PanelSplit
                yes={{
                  title: "Do",
                  items: [
                    "Add only contact details that you are entitled to use",
                    "Keep to enquiries about the listing",
                  ],
                }}
                no={{
                  title: "Do not",
                  items: [
                    "Collect contact details, pass them on or use them for marketing",
                    "Send spam or abuse",
                    "Ask for passwords or one-time codes",
                  ],
                }}
              />
            </Panel>
            <p>
              If someone in a website conversation reports it, our staff may read it to look into
              the report. Our <Link href="/legal/privacy">Privacy Policy</Link> explains how we
              handle personal data.
            </p>
          </TermsSection>

          <TermsSection
            {...section("arrangements")}
            lead="Any arrangement is made directly and independently between users. We are not a party to it."
          >
            <Panel statement="You are responsible for your own decisions.">
              <PanelPoints
                points={[
                  {
                    icon: UsersIcon,
                    title: "People",
                    body: "Deciding whether to deal with another person, and checking who they are.",
                  },
                  {
                    icon: HandshakeIcon,
                    title: "Agreement",
                    body: "Agreeing the price, payment, handover and what happens if plans change.",
                  },
                  {
                    icon: PackageSearchIcon,
                    title: "Goods",
                    body: "Inspecting goods and declaring them accurately.",
                  },
                  {
                    icon: ReceiptTextIcon,
                    title: "Charges",
                    body: "Any customs duties, taxes, permits or airline charges that apply.",
                  },
                  {
                    icon: UmbrellaIcon,
                    title: "Insurance",
                    body: "Any insurance you need.",
                  },
                ]}
              />
              <PanelLinks links={[{ href: "/safety", label: "Read our safety guidelines" }]} />
            </Panel>
            <p>
              Please read the safety guidelines before you agree to anything. Publishing a listing
              is not a recommendation of the traveller, the journey or any goods.
            </p>
            <p>
              If you have a dispute with another user, it is for the two of you to resolve. You can
              still report behaviour that breaks these terms to us.
            </p>
          </TermsSection>

          <TermsSection
            {...section("moderation")}
            lead="We may review, refuse, pause or remove listings, and restrict or suspend accounts that break these terms or our policies."
          >
            <Panel statement="A listing being live does not mean we have verified it.">
              <PanelPoints
                points={[
                  {
                    icon: ScanSearchIcon,
                    title: "Checks before publishing",
                    body: "Some listings are checked before they go live. We use both automated checks and human review.",
                  },
                  {
                    icon: FlagIcon,
                    title: "Reports",
                    body: "A live listing may be taken down while we look into reports or a possible breach.",
                  },
                  {
                    icon: UserXIcon,
                    title: "Suspension",
                    body: "When an account is suspended, its owner is signed out and its listings are hidden. A suspension may last for a fixed time or have no end date.",
                  },
                  {
                    icon: LandmarkIcon,
                    title: "Authorities",
                    body: "We may report unlawful activity to the authorities where appropriate.",
                  },
                ]}
              />
              <PanelLinks
                links={[
                  { href: "/contact", label: "Ask us to review a decision" },
                  { href: "/contact#report", label: "Report a problem" },
                ]}
              />
            </Panel>
            <p>
              We do not check every listing or message in advance. You can ask us to review a
              decision through our contact page. If you see something that breaks these terms,
              please report it.
            </p>
          </TermsSection>

          <TermsSection
            {...section("liability")}
            lead="We are responsible for the service we provide. Users are responsible for their own listings, goods, conduct and arrangements."
          >
            <Panel statement="To the maximum extent permitted by law, we are not responsible for:">
              <PanelPoints
                points={[
                  {
                    icon: UsersIcon,
                    title: "Users’ conduct",
                    body: "What users say, do or fail to do.",
                  },
                  {
                    icon: FileTextIcon,
                    title: "Users’ content",
                    body: "Whether a user’s listing or message is accurate, complete or lawful.",
                  },
                  {
                    icon: LuggageIcon,
                    title: "Goods and baggage",
                    body: "The condition, contents, legality, loss, damage, delay or seizure of any goods or baggage.",
                  },
                  {
                    icon: HandshakeIcon,
                    title: "Dealings between users",
                    body: "Payments, losses or disputes between users, or an arrangement that is not completed.",
                  },
                  {
                    icon: LandmarkIcon,
                    title: "Third parties",
                    body: "Decisions by airlines, customs, border or other authorities, or the acts of other third parties.",
                  },
                ]}
              />
              <PanelBand title="Your legal rights stay in place">
                Nothing in these terms excludes or limits liability that cannot be excluded or
                limited by law, or takes away any consumer right that the law gives you.
              </PanelBand>
            </Panel>
          </TermsSection>

          <TermsSection
            {...section("changes")}
            lead="We may update these terms as the service or the law changes. We will tell you about material changes."
          >
            <Panel statement="The current version is always on this page, with its effective date at the top.">
              <PanelLinks links={[{ href: "/contact", label: "Questions? Contact us" }]} />
            </Panel>
            <p>If part of these terms cannot be enforced, the rest still applies.</p>
          </TermsSection>

          <RelatedPolicies
            items={[
              {
                href: "/legal/privacy",
                title: "Privacy Policy",
                body: "How we collect, use and protect personal data.",
              },
              {
                href: "/legal/prohibited-content",
                title: "Prohibited Content",
                body: "What must never be listed or arranged.",
              },
              {
                href: "/legal/cookies",
                title: "Cookie Policy",
                body: "How we use cookies and similar technologies.",
              },
              {
                href: "/contact",
                title: "Contact & Support",
                body: "Ask a question or report a problem.",
              },
            ]}
          />
        </div>
      </div>
    </div>
  );
}
