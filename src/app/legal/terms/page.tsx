import Link from "next/link";
import {
  BellRingIcon,
  CalendarClockIcon,
  CopyXIcon,
  FileTextIcon,
  FlagIcon,
  HandshakeIcon,
  LandmarkIcon,
  LockKeyholeIcon,
  LuggageIcon,
  PackageIcon,
  PackageSearchIcon,
  PencilLineIcon,
  ReceiptTextIcon,
  ScaleIcon,
  ScanSearchIcon,
  SearchIcon,
  ShieldXIcon,
  StampIcon,
  TriangleAlertIcon,
  UmbrellaIcon,
  UserCheckIcon,
  UserXIcon,
  UsersIcon,
  WalletIcon,
} from "lucide-react";
import { brand } from "@/config/brand.config";
import { legalMetadata, LegalShell } from "@/components/legal/legal-page";
import { TermsList, TermsSection } from "@/components/legal/terms-elements";
import {
  ConnectionDiagram,
  Panel,
  PanelBand,
  PanelLinks,
  PanelPoints,
  PanelRoute,
  PanelSplit,
} from "@/components/legal/terms-panels";

export const metadata = legalMetadata("terms");

const SECTIONS = [
  { id: "who-we-are", title: "Who we are" },
  { id: "the-service", title: "What the service is" },
  { id: "your-account", title: "Your account" },
  { id: "listings", title: "Listings" },
  { id: "parcel-requests", title: "Parcel requests" },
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
  return (
    <LegalShell
      slug="terms"
      intro={`What you can expect from ${brand.name}, what we ask of you, and where our role begins and ends.`}
      sections={SECTIONS}
      related={["user-responsibilities", "prohibited-items", "fees", "privacy", "liability"]}
    >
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
                body: "Someone who publishes a listing for spare luggage capacity on a journey they are taking, or who offers to carry a parcel request.",
              },
              {
                icon: PackageIcon,
                title: "Sender",
                body: "Someone who posts a parcel request for an item they want carried by a traveller.",
              },
              {
                icon: SearchIcon,
                title: "Enquirer",
                body: "Someone who searches listings or parcel requests, or contacts another user about one.",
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
          In these terms, “listing” means both a luggage space listing and a parcel request, unless
          we say otherwise.
        </p>
        <p>
          They apply whenever you visit {brand.name}, create an account, publish a listing or parcel
          request, or contact another user. If you do not agree to them, please do not use the
          service.
        </p>
      </TermsSection>

      <TermsSection
        {...section("the-service")}
        lead="We provide listing and discovery technology only. Travellers publish available luggage space, and senders publish parcel requests for items they need carried. Other users find them and get in touch directly."
      >
        <Panel
          statement={`${brand.name} connects people through technology. We do not transport, receive or deliver luggage or goods.`}
        >
          <ConnectionDiagram />
          <PanelSplit
            yes={{
              title: "What we do",
              items: [
                "Publish travellers’ listings and senders’ parcel requests",
                "Help people search by route, date, space, weight and price",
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
          We are not an airline, courier, freight forwarder, customs broker or travel agent. Using{" "}
          {brand.name} does not create a transport, shipping or delivery contract with us.
        </p>
        <p>
          A parcel request is an invitation for travellers to get in touch. It is not an order
          placed with us, and we do not accept, assign or carry out any request. No traveller is
          obliged to respond to a request or to carry anything.
        </p>
        <p>
          We do not promise that a listing will receive enquiries, that a traveller will reply, or
          that an arrangement will be agreed or completed. The service may sometimes be interrupted,
          changed or unavailable.
        </p>
      </TermsSection>

      <TermsSection
        {...section("your-account")}
        lead="You need an account to publish a listing or a parcel request. You are responsible for keeping it accurate and secure."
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
            Confirming an email address shows only that someone could access it at that time. It
            does not verify a person’s identity or their journey.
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
          <li>the listing follows these terms and our Prohibited Items Policy.</li>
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
        {...section("parcel-requests")}
        lead="A parcel request must describe a real item that you, the sender, want carried, and describe all of it accurately."
      >
        <p>
          When you post or change a parcel request, you confirm each of the following, and we keep a
          record of when you did so and which version of these statements you accepted:
        </p>
        <TermsList>
          <li>
            you have described everything that will be in the parcel, accurately and completely;
          </li>
          <li>
            nothing in it is a prohibited item, and you have checked that any restricted goods are
            allowed by both countries and by the airline;
          </li>
          <li>
            the traveller may open and inspect everything before agreeing, and may refuse to carry
            any of it, at any time up to and including the handover;
          </li>
          <li>
            you will hand it over unsealed, packed in front of the traveller or open for inspection,
            and never as a sealed, wrapped or uninspectable package;
          </li>
          <li>
            you own the items or have permission to send them, and you will tell the traveller about
            anything that must be declared at customs.
          </li>
        </TermsList>
        <Panel statement="A traveller decides for themselves what they carry.">
          <PanelPoints
            points={[
              {
                icon: ScaleIcon,
                title: "Weight",
                body: `The weight you give is an estimate. 32 kg is ${brand.name}’s own limit for one request, not an airline allowance. What a traveller can carry depends on their airline and ticket.`,
              },
              {
                icon: WalletIcon,
                title: "Budget",
                body: "A budget is an indication of what you are willing to pay. It is not a price set or guaranteed by us, and any payment is agreed directly between you and the traveller.",
              },
              {
                icon: ReceiptTextIcon,
                title: "Free to post",
                body: "Posting a parcel request is free. We take no fee or commission from senders or from the travellers who contact them.",
              },
              {
                icon: CalendarClockIcon,
                title: "Ends automatically",
                body: "A request ends after the date you need the item by. You can pause, edit or remove it at any time. Changes are checked again and you confirm the statements above again.",
              },
            ]}
          />
          <PanelLinks
            links={[
              { href: "/legal/listing-rules#parcel-requests", label: "Rules for parcel requests" },
              { href: "/legal/prohibited-items", label: "Read the Prohibited Items Policy" },
            ]}
          />
        </Panel>
        <p>
          You remain responsible for your goods until a traveller accepts them, and for the accuracy
          of everything you told them. A traveller who carries an item is responsible, at every
          border, for what is in their baggage. That is why the traveller must always be able to
          inspect it, and why giving false or incomplete information about contents is a serious
          breach of these terms.
        </p>
      </TermsSection>

      <TermsSection
        {...section("prohibited-items")}
        lead="You must follow all applicable laws, customs and import/export rules, and airline rules, in every country involved in a journey."
      >
        <Panel statement="Listings, messages and arrangements must follow our Prohibited Items Policy.">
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
                href: "/legal/prohibited-items",
                label: "Read the Prohibited Items Policy",
              },
            ]}
          />
        </Panel>
        <p>
          The full policy applies, not only these examples. A route being available on {brand.name}{" "}
          does not mean that a particular item may lawfully be carried on it. Check with the airline
          and the customs authorities before you agree to anything.
        </p>
      </TermsSection>

      <TermsSection
        {...section("fees")}
        lead="Travellers pay a one-off platform fee to publish a luggage space listing. It is a percentage of the listing value, with a minimum and a maximum. Posting a parcel request is free."
      >
        <Panel statement="The listing value is the available space multiplied by the price per kilogram.">
          <PanelPoints
            points={[
              {
                icon: ReceiptTextIcon,
                title: "Shown before you pay",
                body: "You see the full calculation and the exact amount first. Nothing is ever charged automatically.",
              },
              {
                icon: LandmarkIcon,
                title: "US dollars, Canadian dollars or British pounds",
                body: "The fee is charged in the listing’s own currency. We do not convert it.",
              },
            ]}
          />
          <PanelLinks
            links={[
              { href: "/legal/fees", label: "Current fees and free launch period" },
              { href: "/legal/refunds", label: "Refunds and cancellation" },
            ]}
          />
        </Panel>
        <p>
          The fee is for publishing the listing until its departure date. It is not a payment for
          carrying anything, and it is based on what the traveller offers, not on what users later
          agree. We do not charge people to search, to post a parcel request, or to contact
          travellers or senders, and we take no commission on arrangements between users.
        </p>
        <p>
          The Payment and Fees Policy and the Refund and Cancellation Policy form part of these
          terms.
        </p>
      </TermsSection>

      <TermsSection
        {...section("contact-details")}
        lead="You choose which contact methods are shown on your listing or parcel request, and nothing is shown unless you agree to it."
      >
        <Panel statement="Use another person’s contact details only for enquiries about their listing or request.">
          <PanelSplit
            yes={{
              title: "Do",
              items: [
                "Add only contact details that you are entitled to use",
                "Keep to enquiries about the listing or request",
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
          If someone in a website conversation reports it, our staff may read it to look into the
          report. Our <Link href="/legal/privacy">Privacy Policy</Link> explains how we handle
          personal data.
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
                body: "Senders describing goods fully and handing them over unsealed; travellers inspecting them and declaring them accurately.",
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
          Please read the safety guidelines before you agree to anything. Publishing a listing is
          not a recommendation of the traveller, the journey or any goods.
        </p>
        <p>
          If you have a dispute with another user, it is for the two of you to resolve. You can
          still report behaviour that breaks these terms to us.
        </p>
      </TermsSection>

      <TermsSection
        {...section("moderation")}
        lead="We may review, refuse, pause or remove listings and parcel requests, and restrict or suspend accounts that break these terms or our policies."
      >
        <Panel statement="A listing being live does not mean we have verified it.">
          <PanelPoints
            points={[
              {
                icon: ScanSearchIcon,
                title: "Checks before publishing",
                body: "Some listings and parcel requests are checked before they go live, and a live one may be checked again after it is changed. We use both automated checks and human review.",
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
              { href: "/contact?topic=report", label: "Report a problem" },
            ]}
          />
        </Panel>
        <p>
          We do not check every listing or message in advance. You can ask us to review a decision
          through our contact page. If you see something that breaks these terms, please report it.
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
                body: "Whether a user’s listing, parcel request, declaration or message is accurate, complete or lawful.",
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
            Nothing in these terms excludes or limits liability that cannot be excluded or limited
            by law, or takes away any consumer right that the law gives you.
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
        <p>
          If you keep using {brand.name} after a change takes effect, the new version applies to
          you. If you do not agree with it, stop using the service and delete your account.
        </p>
        <p>If part of these terms cannot be enforced, the rest still applies.</p>
      </TermsSection>
    </LegalShell>
  );
}
