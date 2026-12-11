import type { Metadata } from "next";
import Link from "next/link";
import { brand } from "@/config/brand.config";
import { PageHero, Prose } from "@/components/marketing/page-hero";
import { Section } from "@/components/marketing/section";

export const metadata: Metadata = {
  title: "About",
  description: `About ${brand.name}: what the platform is, and what it isn't.`,
};

export default function AboutPage() {
  return (
    <>
      <PageHero
        eyebrow="About"
        title={`Why we’re building ${brand.name}`}
        description={brand.tagline}
      />
      <Section>
        <Prose>
          <p>
            Every day, people travel between cities and countries with plans, dates and luggage
            allowances that others might like to know about. {brand.name} gives travellers a clear,
            simple way to publish that information, and gives everyone else a fast way to search it.
          </p>
          <h2>What we believe</h2>
          <ul>
            <li>
              <strong>Simple publishing.</strong> Posting a journey shouldn’t take a long sign-up
              process.
            </li>
            <li>
              <strong>Privacy by default.</strong> Contact details are only shown when a publisher
              explicitly chooses to share them.
            </li>
            <li>
              <strong>Honesty.</strong> No fake listings, fake reviews, inflated numbers or
              verification badges we haven’t earned.
            </li>
            <li>
              <strong>Clear boundaries.</strong> We describe accurately what the platform does and
              doesn’t do.
            </li>
          </ul>
          <h2>What {brand.name} is, and isn’t</h2>
          <p>
            {brand.name} is website technology for publishing, searching, discovering and promoting
            listings. It is not an airline, courier, freight forwarder, customs broker, travel agent
            or emergency-response provider. It does not receive, inspect, store, carry or deliver
            anyone’s goods or baggage, and it doesn’t hold money for arrangements between users.
          </p>
          <h2>Where we operate</h2>
          <p>
            {brand.name} is built for travellers worldwide, but countries and routes are only
            enabled after we’ve reviewed the rules that apply to them. Some routes may not be
            available.
          </p>
          <h2>Get in touch</h2>
          <p>
            Questions or feedback? Visit our <Link href="/contact">contact page</Link>.
          </p>
        </Prose>
      </Section>
    </>
  );
}
