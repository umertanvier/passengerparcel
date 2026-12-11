import type { Metadata } from "next";
import Link from "next/link";
import { brand } from "@/config/brand.config";
import { LegalDocument } from "@/components/legal/legal-document";

export const metadata: Metadata = {
  title: "Prohibited content policy",
  description: `What must never be listed or arranged through ${brand.name}.`,
};

export default function ProhibitedContentPage() {
  return (
    <LegalDocument
      title="Prohibited content policy"
      description="Listings and messages must never be used for anything on this list."
    >
      <p>
        {brand.name} is a listing and discovery service. Everyone who uses it must follow the law in
        every country involved in a journey, as well as the rules of the airlines concerned. We may
        remove content and suspend accounts that break this policy, and we may report unlawful
        activity to the authorities where appropriate.
      </p>
      <h2>Prohibited goods</h2>
      <p>Listings and messages must not advertise, offer or arrange the carriage of:</p>
      <ul>
        <li>Illegal drugs, controlled substances or drug paraphernalia</li>
        <li>Weapons, ammunition, explosives, fireworks or parts of weapons</li>
        <li>
          Dangerous goods restricted by airlines or aviation authorities, such as flammable, toxic,
          corrosive or radioactive materials, compressed gases, and restricted lithium batteries
        </li>
        <li>Counterfeit, stolen or illegally obtained goods</li>
        <li>Currency, securities or valuables carried to avoid declaration rules</li>
        <li>Protected wildlife, plants or products made from them</li>
        <li>Human remains or anything else prohibited by customs or import/export rules</li>
        <li>Prescription medicines for anyone other than the traveller</li>
        <li>Any item whose contents the traveller cannot inspect and fully understand</li>
      </ul>
      <h2>Prohibited activity</h2>
      <ul>
        <li>
          Using {brand.name} to avoid airline baggage fees, customs duties, inspections, import
          restrictions or security procedures
        </li>
        <li>
          Misrepresenting your identity, journey, travel dates, available capacity or the listing
        </li>
        <li>Fake, duplicate or spam listings, or listings for journeys you aren’t taking</li>
        <li>Advertising courier, freight or commercial transport services</li>
        <li>Fraud, scams, phishing or requests for passwords and one-time codes</li>
        <li>Harassment, hate speech, threats or discrimination</li>
        <li>Sharing other people’s personal data without their permission</li>
      </ul>
      <h2>How we enforce this policy</h2>
      <p>
        We use a mix of automated checks and human review. Listings may be held for review before
        they’re published. We record the reason for every moderation decision. If your listing or
        account is removed, you can ask us to review the decision.
      </p>
      <h2>Report a problem</h2>
      <p>
        If you see content that breaks this policy, please{" "}
        <Link href="/contact#report">report it</Link>.
      </p>
    </LegalDocument>
  );
}
