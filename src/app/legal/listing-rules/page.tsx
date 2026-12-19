import Link from "next/link";
import { LegalPage, legalMetadata } from "@/components/legal/legal-page";
import { TermsList } from "@/components/legal/terms-elements";
import { Panel, PanelBand, PanelRoute, PanelSplit } from "@/components/legal/terms-panels";
import { LISTING_LIMITS } from "@/lib/listing-rules";
import { PARCEL_LIMITS } from "@/lib/validation/parcel-request";

export const metadata = legalMetadata("listing-rules");

export default function ListingRulesPage() {
  return (
    <LegalPage
      slug="listing-rules"
      intro="A listing is a promise about a real journey. Keep it accurate, and people can rely on it. Parcel requests have their own rules, set out below."
      related={["prohibited-items", "fees", "refunds", "user-responsibilities"]}
      sections={[
        {
          id: "what-to-list",
          title: "What you can list",
          lead: "Spare luggage space on a journey that you will make yourself.",
          body: (
            <Panel statement="One journey, one traveller, one listing.">
              <PanelSplit
                yes={{
                  title: "A listing must have",
                  items: [
                    "The real route and departure date",
                    `Space you can really offer, from ${LISTING_LIMITS.minCapacityKg} to ${LISTING_LIMITS.maxCapacityKg} kg`,
                    "A price per kilogram in US dollars, Canadian dollars or British pounds",
                    "At least one way to contact you, shown with your consent",
                  ],
                }}
                no={{
                  title: "A listing must not",
                  items: [
                    "Offer a journey you are not taking",
                    "Repeat another live listing",
                    "Advertise a courier or freight business",
                    "Invite prohibited items, or promise to avoid customs",
                  ],
                }}
              />
            </Panel>
          ),
        },
        {
          id: "accuracy",
          title: "Keeping it accurate",
          lead: "You are responsible for everything in your listing, on the day you publish it and until it ends.",
          body: (
            <>
              <TermsList>
                <li>Offer only space that your airline allows you to use in this way.</li>
                <li>
                  Say so in the listing if there is something you will not carry, or a date by which
                  you need to know.
                </li>
                <li>Pause the listing if your space is taken. Remove it if you are not going.</li>
                <li>
                  List a departure no more than {LISTING_LIMITS.maxDaysAhead} days ahead, with no
                  more than {LISTING_LIMITS.maxOpenListingsPerUser} open listings at once.
                </li>
              </TermsList>
            </>
          ),
        },
        {
          id: "currency",
          title: "Price and currency",
          lead: "You choose US dollars, Canadian dollars or British pounds, and your price stays in that currency.",
          body: (
            <p>
              Where we show a US or Canadian dollar price in the other of those two currencies, it
              is a guide worked out from a published exchange rate and marked as approximate. It
              does not change your listing, your fee or what you agree with anyone.
            </p>
          ),
        },
        {
          id: "life-of-a-listing",
          title: "From saving to departure",
          lead: "A listing goes live once any fee that applies is paid and any review is finished.",
          body: (
            <>
              <Panel statement="A listing never renews, and never costs you anything after it is published.">
                <PanelRoute
                  steps={[
                    {
                      title: "Saved",
                      body: "Only you can see it. You can change everything or remove it.",
                    },
                    {
                      title: "Live",
                      body: "People can find it. You can correct details, pause it or remove it.",
                    },
                    { title: "Ended", body: "It expires by itself after the departure date." },
                  ]}
                />
                <PanelBand title="Fixed once live">
                  Route, departure date, space, price and currency cannot be changed after
                  publishing. A different journey needs a new listing.
                </PanelBand>
              </Panel>
            </>
          ),
        },
        {
          id: "parcel-requests",
          title: "Parcel requests",
          lead: "A parcel request tells travellers exactly what you need carried, where and by when.",
          body: (
            <>
              <Panel statement="One item, described in full, by the person sending it.">
                <PanelSplit
                  yes={{
                    title: "A request must have",
                    items: [
                      "A short, specific name for the item, such as “Children’s clothing”, not “Gift” or “Package”",
                      "A full list of everything that will be in the parcel",
                      `An approximate weight from ${PARCEL_LIMITS.minWeightKg} to ${PARCEL_LIMITS.maxWeightKg} kg (our own limit, not an airline allowance)`,
                      `The real route, and the date you need it there by, no more than ${PARCEL_LIMITS.maxDaysAhead} days ahead`,
                      "At least one way to contact you, shown with your consent",
                      "Your confirmation of each safety statement in our Terms",
                    ],
                  }}
                  no={{
                    title: "A request must not",
                    items: [
                      "Leave out, play down or disguise anything that will be in the parcel",
                      "Ask for a sealed, wrapped or pre-packed parcel to be carried unopened",
                      "Include anything in the Prohibited Items Policy",
                      "Offer extra payment to avoid inspection, customs or airline rules",
                      "Advertise a courier, freight or shipping business, or collect goods for resale in bulk",
                      "Repeat another open request of yours",
                    ],
                  }}
                />
              </Panel>
              <p>
                A budget is optional. If you give one, it is in US dollars, Canadian dollars or
                British pounds and is an indication only. You can have up to{" "}
                {PARCEL_LIMITS.maxOpenRequestsPerUser} open requests at once. Posting is free.
              </p>
            </>
          ),
        },
        {
          id: "life-of-a-request",
          title: "From posting to the needed-by date",
          lead: "A parcel request goes live as soon as you post it, unless it is held for a check.",
          body: (
            <Panel statement="A request never costs you anything.">
              <PanelRoute
                steps={[
                  {
                    title: "Live",
                    body: "It goes live straight away, unless it is held for a person to check first.",
                  },
                  {
                    title: "Paused or changed",
                    body: "You can pause, edit or remove it at any time. An edited request may be checked again before it is shown.",
                  },
                  {
                    title: "Ended",
                    body: "It ends automatically after the date you need the item by.",
                  },
                ]}
              />
            </Panel>
          ),
        },
        {
          id: "review",
          title: "Review and removal",
          lead: "Some listings are held for a person to check before they go live. A live listing can be reviewed after a report.",
          body: (
            <p>
              We may refuse, hide or remove a listing or parcel request that breaks these rules.
              What happens to a listing fee is in the{" "}
              <Link href="/legal/refunds">Refund and Cancellation Policy</Link>. A listing or
              request being live does not mean that we have verified the person, the journey or the
              goods.
            </p>
          ),
        },
      ]}
    />
  );
}
