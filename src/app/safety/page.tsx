import type { Metadata } from "next";
import Link from "next/link";
import { brand } from "@/config/brand.config";
import { PageHero, Prose } from "@/components/marketing/page-hero";
import { Section } from "@/components/marketing/section";
import { pageMetadata } from "@/lib/seo";

export const metadata: Metadata = pageMetadata({
  title: "Safety guidelines for sharing luggage space",
  description:
    "What to check before you carry something for someone, or ask a traveller to: inspecting items, airline and customs rules, warning signs and reporting a listing.",
  path: "/safety",
});

export default function SafetyPage() {
  return (
    <>
      <PageHero
        eyebrow="Safety"
        title="Safety guidelines for sharing luggage space"
        description="Read these before you list your spare luggage space, carry something for someone else or contact a traveller."
      />
      <Section>
        <Prose>
          <div className="not-prose mb-10 rounded-2xl border border-destructive/30 bg-destructive/5 p-5 text-sm leading-6">
            <strong className="text-destructive">In an emergency</strong>, contact your local
            emergency services immediately. {brand.name} doesn’t provide emergency response.
          </div>
          <h2>The basics</h2>
          <ul>
            <li>
              Follow all applicable laws, customs and import/export rules, and your airline’s
              baggage rules.
            </li>
            <li>
              Never advertise, accept or carry prohibited or restricted goods. See our{" "}
              <Link href="/legal/prohibited-items">Prohibited Items Policy</Link>.
            </li>
            <li>
              <strong>Never carry an item you haven’t inspected</strong> and whose contents and
              applicable rules you don’t fully understand. Never carry sealed packages for someone
              else. Our guide to{" "}
              <Link href="/help/carrying-items-for-others">carrying items for others</Link> goes
              through the checks.
            </li>
            <li>
              {brand.name} must not be used to avoid baggage fees, customs duties, inspections,
              import restrictions or security procedures.
            </li>
          </ul>
          <h2>Before you agree to anything</h2>
          <ul>
            <li>
              A confirmed email address doesn’t confirm someone’s identity or guarantee their
              honesty.
            </li>
            <li>
              Know your part. See{" "}
              <Link href="/legal/user-responsibilities">what each person must check and do</Link>,
              and <Link href="/how-it-works">how listings work</Link>.
            </li>
            <li>Keep your own written record of what you discuss and agree.</li>
            <li>
              Be cautious of pressure to act quickly, requests to change the agreed items, or
              requests for payment in unusual ways.
            </li>
            <li>Meet in busy public places and tell someone you trust about your plans.</li>
          </ul>
          <h2>Protecting your privacy</h2>
          <ul>
            <li>Only share the contact methods you’re comfortable with.</li>
            <li>
              Never share passwords, one-time codes, bank details or copies of identity documents.
            </li>
            <li>
              {brand.name} will never ask you for your password or one-time codes by email, phone or
              message.
            </li>
          </ul>
          <h2 id="report">Reporting a problem</h2>
          <p>
            If a listing or user seems suspicious, misleading or unlawful, report it. We review
            reports and may remove listings or suspend accounts. Use the report option on the
            listing, or see our <Link href="/contact?topic=report">contact page</Link>. If you
            believe a crime has been committed, contact the police.
          </p>
        </Prose>
      </Section>
    </>
  );
}
