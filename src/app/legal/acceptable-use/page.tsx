import Link from "next/link";
import { EyeOffIcon, MessageCircleWarningIcon, RepeatIcon, ShieldAlertIcon } from "lucide-react";
import { LegalPage, legalMetadata } from "@/components/legal/legal-page";
import { TermsList } from "@/components/legal/terms-elements";
import { Panel, PanelPoints, PanelRoute } from "@/components/legal/terms-panels";
import { brand } from "@/config/brand.config";

export const metadata = legalMetadata("acceptable-use");

export default function AcceptableUsePage() {
  return (
    <LegalPage
      slug="acceptable-use"
      intro={`${brand.name} works when people are honest and treat each other well. These are the limits.`}
      related={["listing-rules", "prohibited-items", "terms", "disputes"]}
      sections={[
        {
          id: "conduct",
          title: "How to treat people",
          lead: "Be truthful and respectful in listings, parcel requests, messages, reports and support requests.",
          body: (
            <Panel statement="These will get your content removed, and may cost you your account.">
              <PanelPoints
                points={[
                  {
                    icon: MessageCircleWarningIcon,
                    title: "Abuse",
                    body: "Harassment, threats, hate speech or discrimination.",
                  },
                  {
                    icon: ShieldAlertIcon,
                    title: "Fraud",
                    body: "Scams, phishing, fake payment requests, or asking for passwords or one-time codes.",
                  },
                  {
                    icon: EyeOffIcon,
                    title: "Pretending",
                    body: "Giving a false identity, journey or description of goods, or posing as our staff.",
                  },
                  {
                    icon: RepeatIcon,
                    title: "Spam",
                    body: "Duplicate listings or requests, bulk messages or unrelated advertising.",
                  },
                ]}
              />
            </Panel>
          ),
        },
        {
          id: "purpose",
          title: "What the service is for",
          lead: "Individual travellers can offer spare luggage space on their own journeys, and individuals can post requests for their own items to be carried by a traveller already making the journey. Other people can contact them about it.",
          body: (
            <>
              <p>You must not use {brand.name} to:</p>
              <TermsList>
                <li>advertise a courier, freight or commercial transport service;</li>
                <li>
                  run a courier, freight or commercial shipping operation, or gather other people’s
                  goods into one request;
                </li>
                <li>
                  ask a traveller to carry something without telling them everything it contains;
                </li>
                <li>
                  avoid airline baggage fees, customs duties, inspections, import restrictions or
                  security procedures;
                </li>
                <li>
                  arrange anything in our{" "}
                  <Link href="/legal/prohibited-items">Prohibited Items Policy</Link>;
                </li>
                <li>arrange the carriage of people, or of anything against a person’s will.</li>
              </TermsList>
            </>
          ),
        },
        {
          id: "technical",
          title: "Using the website itself",
          lead: "Do not interfere with the service or with other people’s use of it.",
          body: (
            <TermsList>
              <li>No scraping, bulk copying or automated collection of contact details.</li>
              <li>No attempts to get around security checks, limits or access controls.</li>
              <li>No uploading of malware or of files designed to mislead.</li>
              <li>No accounts created to get around a suspension.</li>
            </TermsList>
          ),
        },
        {
          id: "content",
          title: "What you post",
          lead: "Your listings, messages and files stay yours. You allow us to store and show them so that we can run the service.",
          body: (
            <>
              <p>
                Post only what you have the right to share, and never another person’s personal
                details without their permission. We can remove content that breaks our rules.
              </p>
              <p>
                We do not check every listing or message before it appears, and we do not endorse
                what users write.
              </p>
            </>
          ),
        },
        {
          id: "enforcement",
          title: "What we do about it",
          lead: "We choose the step that fits: how serious it is, whether it was deliberate and whether it has happened before.",
          body: (
            <>
              <Panel statement="Every moderation decision is made for a recorded reason.">
                <PanelRoute
                  steps={[
                    {
                      title: "Content",
                      body: "We hold back, hide or remove a listing, request or message.",
                    },
                    {
                      title: "Account",
                      body: "We suspend the account for a time, or without an end date. Its listings and requests are hidden.",
                    },
                    {
                      title: "Authorities",
                      body: "We may report suspected crime to the police or another authority.",
                    },
                  ]}
                />
              </Panel>
              <p>
                If you think we got it wrong,{" "}
                <Link href="/contact?topic=complaint">ask us to look again</Link>. You can do this
                even if your account is suspended and you cannot sign in.
              </p>
            </>
          ),
        },
      ]}
    />
  );
}
