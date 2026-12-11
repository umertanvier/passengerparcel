import type { Metadata } from "next";
import { brand } from "@/config/brand.config";
import { LegalDocument } from "@/components/legal/legal-document";

export const metadata: Metadata = {
  title: "Cookie Policy",
  description: `How ${brand.name} uses cookies and similar technologies.`,
};

export default function CookiesPage() {
  return (
    <LegalDocument
      title="Cookie Policy"
      description="We use as few cookies as possible, and none for advertising tracking."
    >
      <h2>Essential cookies</h2>
      <p>
        These keep you signed in, protect forms against abuse and remember security settings. The
        site can’t work properly without them, so they don’t need consent.
      </p>
      <h2>Analytics</h2>
      <p>
        If we use analytics that require consent, we will ask for it first. You can change your
        choice at any time.
      </p>
      <h2>Third parties</h2>
      <p>
        Our bot-protection and payment providers may set their own cookies when you use those
        features. A full list will be published here before launch.
      </p>
      <h2>Managing cookies</h2>
      <p>
        You can block or delete cookies in your browser settings. Blocking essential cookies may
        stop parts of {brand.name} from working.
      </p>
    </LegalDocument>
  );
}
