import Link from "next/link";
import { LegalPage, legalMetadata } from "@/components/legal/legal-page";
import { TermsList } from "@/components/legal/terms-elements";
import { Panel, PanelBand, PanelLinks, PanelSplit } from "@/components/legal/terms-panels";
import { brand } from "@/config/brand.config";

export const metadata = legalMetadata("refunds");

export default function RefundsPage() {
  return (
    <LegalPage
      slug="refunds"
      intro="This covers the listing fee you pay to us. Money that passes between users is between them."
      related={["fees", "disputes", "listing-rules", "terms"]}
      sections={[
        {
          id: "listing-fee",
          title: "When we refund the fee",
          lead: "If we turn down your listing in review before it has ever been live, you get the whole fee back.",
          body: (
            <Panel statement="You pay for a listing to be published. If it never is, you should not pay.">
              <PanelSplit
                yes={{
                  title: "Refunded in full",
                  items: [
                    "We reject the listing in review before it has been live",
                    "You were charged twice for the same listing: we return the extra payment",
                    "Your payment went through but the listing could no longer be published",
                  ],
                }}
                no={{
                  title: "Not refunded",
                  items: [
                    "You remove or pause the listing yourself",
                    "The listing expires, or nobody gets in touch",
                    "Your journey changes or is cancelled",
                    "We remove the listing for breaking our rules after it was live",
                  ],
                }}
              />
              <PanelBand title="Your rights by law">
                You may have a legal right to cancel or to a refund where you live. Nothing here
                takes that away.
              </PanelBand>
            </Panel>
          ),
        },
        {
          id: "how",
          title: "How a refund reaches you",
          lead: "A refund goes back the way you paid, in the same currency and for the same amount.",
          body: (
            <>
              <p>
                When we reject a listing in review, we start the refund ourselves and you do not
                need to ask. PayPal and your bank decide how long it takes to appear. If it has not
                arrived, <Link href="/contact?topic=payment">contact support</Link> with the listing
                and the payment date.
              </p>
              <p>
                We cannot control exchange rates or charges applied by your bank or PayPal, so the
                amount you receive in another currency may differ slightly.
              </p>
            </>
          ),
        },
        {
          id: "cancel-a-listing",
          title: "Cancelling a listing",
          lead: "You can remove your listing at any time from your dashboard.",
          body: (
            <TermsList>
              <li>If you have not published it, there is nothing to pay.</li>
              <li>
                If it is live, it disappears from search straight away. The fee is not returned.
              </li>
              <li>
                Listings published free during the launch period cost nothing, so there is nothing
                to refund.
              </li>
              <li>Tell anyone you have made an arrangement with that your plans have changed.</li>
            </TermsList>
          ),
        },
        {
          id: "between-users",
          title: "Cancelling an arrangement",
          lead: "An arrangement is between you and the other person. Agree before the journey what happens if one of you cancels.",
          body: (
            <p>
              {brand.name} does not hold money for users, so we cannot refund, freeze or recover
              what you paid someone else. If you paid through a bank, card or PayPal, ask them what
              protection you have.
            </p>
          ),
        },
        {
          id: "problem",
          title: "If you disagree",
          lead: "Tell us, and a person will look at it.",
          body: (
            <Panel statement="Please contact us before you open a dispute with PayPal or your bank. It is often quicker.">
              <PanelLinks
                links={[
                  { href: "/contact?topic=payment", label: "Ask about a payment" },
                  { href: "/legal/disputes", label: "How disputes work" },
                ]}
              />
            </Panel>
          ),
        },
      ]}
    />
  );
}
