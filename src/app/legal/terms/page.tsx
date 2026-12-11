import type { Metadata } from "next";
import Link from "next/link";
import { brand } from "@/config/brand.config";
import { LegalDocument } from "@/components/legal/legal-document";

export const metadata: Metadata = {
  title: "Terms of Service",
  description: `The terms that apply when you use ${brand.name}.`,
};

export default function TermsPage() {
  return (
    <LegalDocument
      title="Terms of Service"
      description={`These terms apply to everyone who uses ${brand.name}.`}
    >
      <h2>1. Who we are</h2>
      <p>
        {brand.name} (“we”, “us”) operates a website for publishing, searching and discovering
        travel-related listings. Company details will be added before launch.
      </p>
      <h2>2. What the service is</h2>
      <p>
        {brand.name} provides listing and discovery technology only. We are not a party to any
        arrangement between users. We do not receive, inspect, store, carry or deliver goods or
        baggage, and we are not an airline, courier, freight forwarder, customs broker or travel
        agent. We do not hold or transfer money between users.
      </p>
      <h2>3. Your account</h2>
      <ul>
        <li>You must give accurate information and keep your login details secure.</li>
        <li>Email or phone verification does not verify your identity or your journey.</li>
        <li>You are responsible for activity on your account.</li>
      </ul>
      <h2>4. Listings</h2>
      <ul>
        <li>Listings must describe a real journey that you intend to take, accurately.</li>
        <li>
          You must follow all applicable laws, customs and import/export rules, and airline rules.
        </li>
        <li>
          Listings must follow our{" "}
          <Link href="/legal/prohibited-content">Prohibited Content policy</Link>.
        </li>
        <li>Listings expire automatically after the departure date.</li>
      </ul>
      <h2>5. Fees</h2>
      <p>
        Publishing a listing may require a fee. The amount and how it’s calculated are shown in full
        before you pay. Rules on refunds, edits and renewals will be confirmed here before launch.
      </p>
      <h2>6. Contact details</h2>
      <p>
        You choose which contact methods are shown on your listing, and you must consent to each
        one. Visitors must only use contact details for enquiries about that listing.
      </p>
      <h2>7. Moderation</h2>
      <p>
        We may review, refuse, pause or remove listings, and restrict or suspend accounts that break
        these terms or our policies. You can ask us to review a decision.
      </p>
      <h2>8. Responsibility and liability</h2>
      <p>
        Any arrangement is made directly between users, and users are responsible for their own
        decisions. Nothing in these terms excludes or limits liability that cannot be excluded or
        limited by law. The full liability terms are pending legal review.
      </p>
      <h2>9. Changes and contact</h2>
      <p>
        We will tell you about material changes to these terms. Questions? See our{" "}
        <Link href="/contact">contact page</Link>.
      </p>
    </LegalDocument>
  );
}
