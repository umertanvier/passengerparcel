import Link from "next/link";
import {
  BadgeCheckIcon,
  CompassIcon,
  PackageSearchIcon,
  PhoneCallIcon,
  StampIcon,
  TruckIcon,
  UmbrellaIcon,
} from "lucide-react";
import { LegalPage, legalMetadata } from "@/components/legal/legal-page";
import { Panel, PanelPoints } from "@/components/legal/terms-panels";
import { brand } from "@/config/brand.config";

export const metadata = legalMetadata("disclaimer");

export default function DisclaimerPage() {
  return (
    <LegalPage
      slug="disclaimer"
      intro={`${brand.name} helps people find each other. Please know what we do not do before you rely on us.`}
      related={["liability", "user-responsibilities", "terms", "prohibited-items"]}
      sections={[
        {
          id: "platform-only",
          title: "A listing platform, and nothing more",
          lead: "We publish travellers’ listings and help people get in touch. Everything after that is between them.",
          body: (
            <p>
              We are not an airline, courier, freight forwarder, customs broker, travel agent,
              insurer or payment service. We never touch any goods, and no contract to carry
              anything is made with us.
            </p>
          ),
        },
        {
          id: "no-guarantees",
          title: "What we do not guarantee",
          lead: "Please make your own checks. None of these come with a listing.",
          body: (
            <Panel statement="A live listing is not a recommendation.">
              <PanelPoints
                points={[
                  {
                    icon: TruckIcon,
                    title: "Delivery",
                    body: "We do not promise that anything will be carried or will arrive.",
                  },
                  {
                    icon: PackageSearchIcon,
                    title: "Contents",
                    body: "We do not inspect or verify any item or package.",
                  },
                  {
                    icon: BadgeCheckIcon,
                    title: "Identity",
                    body: "A confirmed email address shows only that someone could use it. It does not prove who they are. We do not check phone numbers.",
                  },
                  {
                    icon: CompassIcon,
                    title: "Journeys",
                    body: "We do not confirm tickets, flights or travel plans.",
                  },
                  {
                    icon: UmbrellaIcon,
                    title: "Insurance",
                    body: "We provide no insurance for people, goods or baggage.",
                  },
                  {
                    icon: StampIcon,
                    title: "Compliance",
                    body: "We do not confirm that an item or arrangement meets customs or airline rules.",
                  },
                ]}
              />
            </Panel>
          ),
        },
        {
          id: "travel-information",
          title: "Travel information",
          lead: "Our Travel Help Centre gives general information, not medical, legal, customs or immigration advice.",
          body: (
            <>
              <p>
                Rules change, and we may not know straight away. Check with the official source
                before you act. Links to other websites are there to help. We do not run them.
              </p>
              <Panel statement="In an emergency, contact the local authorities directly.">
                <PanelPoints
                  points={[
                    {
                      icon: PhoneCallIcon,
                      title: "We cannot send help",
                      body: (
                        <>
                          {brand.name} does not dispatch police, ambulance or fire services and does
                          not monitor messages for emergencies. Our{" "}
                          <Link href="/help#emergency-numbers">emergency numbers</Link> show their
                          source and the date we checked them, but they can change.
                        </>
                      ),
                    },
                  ]}
                />
              </Panel>
            </>
          ),
        },
        {
          id: "availability",
          title: "The website",
          lead: "We work to keep the service running and correct, but it may sometimes be interrupted or contain mistakes.",
          body: (
            <p>
              If you find something wrong, please <Link href="/contact">tell us</Link>. This
              disclaimer does not limit any right that the law gives you.
            </p>
          ),
        },
      ]}
    />
  );
}
