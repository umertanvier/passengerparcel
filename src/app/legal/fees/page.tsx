import { Suspense } from "react";
import Link from "next/link";
import { CurrentFees, PaymentsOpen, TrialStatus } from "@/components/legal/current-fees";
import { LegalPage, legalMetadata } from "@/components/legal/legal-page";
import { TermsList } from "@/components/legal/terms-elements";
import { Panel, PanelSplit } from "@/components/legal/terms-panels";
import { brand } from "@/config/brand.config";

export const metadata = legalMetadata("fees");

export default function FeesPage() {
  return (
    <LegalPage
      slug="fees"
      intro="Travellers pay one fee, once, to publish a listing. Searching and getting in touch are free."
      related={["refunds", "listing-rules", "terms", "disputes"]}
      sections={[
        {
          id: "the-fee",
          title: "The listing fee",
          lead: "The fee is a percentage of the listing value: the space you offer multiplied by your price per kilogram.",
          body: (
            <>
              <Suspense fallback={<div className="min-h-96" aria-busy="true" />}>
                <CurrentFees />
              </Suspense>
              <p>
                If the percentage comes to less than the minimum, the minimum applies. If it comes
                to more than the maximum, the maximum applies. Amounts are rounded to the nearest
                cent.
              </p>
              <p>
                The fee is based on what you offer, not on what you later agree with anyone or
                whether the space is used.
              </p>
            </>
          ),
        },
        {
          id: "trial",
          title: "Free launch period",
          lead: "During the launch period you can publish without a fee, and we do not ask for payment details.",
          body: (
            <>
              <Suspense fallback={<div className="min-h-60" aria-busy="true" />}>
                <TrialStatus />
              </Suspense>
              <TermsList>
                <li>A listing published free stays live until its departure date.</li>
                <li>We never charge for it later, and nothing renews or turns into a paid plan.</li>
                <li>
                  What counts is when you publish. If the listing fee is introduced, a listing that
                  was only saved before then needs the fee if you publish it afterwards.
                </li>
              </TermsList>
            </>
          ),
        },
        {
          id: "currencies",
          title: "US dollars, Canadian dollars and British pounds",
          lead: "Your fee is worked out and charged in the currency of your listing.",
          body: (
            <>
              <p>
                Each currency has its own minimum and maximum. We do not convert your listing, your
                fee or a past payment from one currency to another. A price marked “about” is a
                guide based on a published exchange rate.
              </p>
              <p>
                Your bank, card issuer or PayPal may convert the payment or add its own charge if
                your card or account uses another currency. That is between you and them.
              </p>
            </>
          ),
        },
        {
          id: "paying",
          title: "How you pay",
          lead: "You see the full calculation and the exact amount, and you decide whether to pay.",
          body: (
            <>
              <Suspense fallback={null}>
                <PaymentsOpen />
              </Suspense>
              <TermsList>
                <li>Payments are handled by PayPal, on PayPal’s own pages.</li>
                <li>We never see or store your card or bank details.</li>
                <li>
                  We charge once for each listing. There is no subscription, and we keep no payment
                  method to use again.
                </li>
                <li>
                  If a payment fails, the listing is not published. Your details are kept so you can
                  try again.
                </li>
              </TermsList>
            </>
          ),
        },
        {
          id: "what-it-covers",
          title: "What the fee covers",
          lead: "It pays for publishing the listing until its departure date, and for nothing else.",
          body: (
            <Panel
              statement={`${brand.name} takes no commission and holds no money between users.`}
            >
              <PanelSplit
                yes={{
                  title: "Included",
                  items: [
                    "Your listing in search until departure",
                    "Website messages from people who are interested",
                    "Pausing or correcting the listing",
                  ],
                }}
                no={{
                  title: "Not included",
                  items: [
                    "Carriage, delivery or insurance of goods",
                    "Any promise that people will get in touch",
                    "Customs duties, taxes or airline charges",
                    "Payments between you and another user",
                  ],
                }}
              />
            </Panel>
          ),
        },
        {
          id: "changes",
          title: "If fees change",
          lead: "A new fee applies only to listings that have not been paid for or published yet.",
          body: (
            <p>
              The fee you see before you pay is the fee you pay. For refunds, see the{" "}
              <Link href="/legal/refunds">Refund and Cancellation Policy</Link>. For a question
              about a payment, <Link href="/contact?topic=payment">contact support</Link>.
            </p>
          ),
        },
      ]}
    />
  );
}
