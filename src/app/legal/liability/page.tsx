import Link from "next/link";
import { LegalPage, legalMetadata } from "@/components/legal/legal-page";
import { TermsList } from "@/components/legal/terms-elements";
import { Panel, PanelBand, PanelSplit } from "@/components/legal/terms-panels";
import { brand } from "@/config/brand.config";

export const metadata = legalMetadata("liability");

export default function LiabilityPage() {
  return (
    <LegalPage
      slug="liability"
      intro="We answer for the website we run. The people who use it answer for their goods, their journeys and their dealings with each other."
      related={["disclaimer", "terms", "user-responsibilities", "disputes"]}
      sections={[
        {
          id: "who-answers",
          title: "Who answers for what",
          lead: `${brand.name} is a place to list and find luggage space. We are not a party to what users arrange.`,
          body: (
            <Panel statement="We answer for our service. Users answer for theirs.">
              <PanelSplit
                yes={{
                  title: "We answer for",
                  items: [
                    "Running the website with reasonable care",
                    "Charging the fee we showed you, and refunds we owe you",
                    "Looking after personal data as our Privacy Policy says",
                  ],
                }}
                no={{
                  title: "Users answer for",
                  items: [
                    "What they say, publish, agree and do",
                    "What they carry or ask others to carry",
                    "Customs, airline and legal compliance",
                    "Payments and losses between them",
                  ],
                }}
              />
            </Panel>
          ),
        },
        {
          id: "what-we-exclude",
          title: "What we are not responsible for",
          lead: "To the extent the law allows, we are not responsible for loss that comes from any of the following.",
          body: (
            <TermsList>
              <li>Goods or baggage that are lost, damaged, delayed, seized or not as described.</li>
              <li>An arrangement that is cancelled, not completed or goes wrong.</li>
              <li>A listing, profile or message that is inaccurate, incomplete or unlawful.</li>
              <li>
                Decisions by airlines, customs, border officials, police or other authorities,
                including fines and penalties.
              </li>
              <li>Payments made between users.</li>
              <li>Services run by others, such as PayPal, or websites that we link to.</li>
              <li>The website being interrupted for reasons outside our reasonable control.</li>
              <li>
                Loss that neither of us could reasonably have expected when you used the service.
              </li>
            </TermsList>
          ),
        },
        {
          id: "what-we-never-exclude",
          title: "What we do not exclude",
          lead: "Some responsibility cannot be limited by law, and we do not try to.",
          body: (
            <Panel statement="Nothing in our documents removes a right that the law gives you.">
              <PanelBand title="That includes">
                Responsibility for fraud, for death or personal injury caused by negligence, and any
                consumer right that cannot be excluded where you live.
              </PanelBand>
            </Panel>
          ),
        },
        {
          id: "your-part",
          title: "Your part",
          lead: "If you break these rules or the law and someone suffers a loss, you may be responsible for it.",
          body: (
            <p>
              Please take reasonable steps to limit any loss, for example by acting quickly and
              keeping evidence. If you think we have let you down,{" "}
              <Link href="/contact?topic=complaint">make a complaint</Link> so that we can look into
              it.
            </p>
          ),
        },
      ]}
    />
  );
}
