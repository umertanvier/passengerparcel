import type { Metadata } from "next";
import Link from "next/link";
import { brand } from "@/config/brand.config";
import { LegalDocument } from "@/components/legal/legal-document";

export const metadata: Metadata = {
  title: "Privacy Policy",
  description: `How ${brand.name} collects, uses and protects personal data.`,
};

export default function PrivacyPage() {
  return (
    <LegalDocument
      title="Privacy Policy"
      description="We collect only what we need, and we never show your contact details without your consent."
    >
      <h2>What we collect</h2>
      <ul>
        <li>
          <strong>Account data:</strong> name or display name, email address and, if you verify one,
          your phone number. To verify a number we send it a code by text through our SMS provider
          (Twilio), which processes the number to deliver the code.
        </li>
        <li>
          <strong>Google or Facebook sign-in:</strong> if you choose to sign in with Google or
          Facebook, they tell us your name and email address and give us an ID for your account with
          them. We use your first name as your starting display name, which you can change. We don’t
          store your profile photo, we don’t see your Google or Facebook password, and we never post
          anything to those accounts. You can disconnect them under Dashboard → Account security.
        </li>
        <li>
          <strong>Listing data:</strong> route, dates, capacity, price, optional airline and
          description, and the contact methods you choose to show.
        </li>
        <li>
          <strong>Payment records:</strong> amounts and payment status. Card details are handled by
          our payment provider. We never see or store them.
        </li>
        <li>
          <strong>Search and usage data:</strong> searches and clicks, analysed in aggregate to
          understand demand. We don’t show your search history to other users.
        </li>
        <li>
          <strong>Messages:</strong> if you use website messaging, the messages you send and
          receive, stored so both people can read the conversation. Our staff read a conversation
          only when one of the people in it reports it, and each time they do it’s logged.
        </li>
        <li>
          <strong>Safety records:</strong> reports, blocks and moderation decisions.
        </li>
      </ul>
      <p>We do not ask for passport scans, tickets or other travel documents.</p>
      <h2>How contact details are shown</h2>
      <p>
        Your contact details are stored separately from your public listing. They are shown only for
        the methods you select and explicitly consent to, and we take steps to protect them from
        automated scraping.
      </p>
      <h2>Why we use your data</h2>
      <ul>
        <li>To run your account and publish your listings</li>
        <li>To send verification emails and texts, and the search alerts you sign up for</li>
        <li>To deliver your messages and email you when a new message arrives</li>
        <li>To process listing fees and keep financial records</li>
        <li>To prevent fraud and abuse, and to enforce our policies</li>
        <li>To improve the service using aggregated analytics</li>
      </ul>
      <h2>Your choices and rights</h2>
      <p>
        You can update your profile, change your contact preferences, unsubscribe from alerts and
        request deletion of your account. Depending on where you live, you may have further rights,
        such as access, correction and objection.
      </p>
      <h2>Retention and security</h2>
      <p>
        We keep data only as long as we need it, use encryption in transit, hash passwords and
        restrict staff access by role. Specific retention periods will be published before launch.
      </p>
      <h2>Contact</h2>
      <p>
        For privacy questions or requests, see our <Link href="/contact">contact page</Link>.
      </p>
    </LegalDocument>
  );
}
