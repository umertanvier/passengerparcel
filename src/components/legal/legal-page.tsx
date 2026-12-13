import type { Metadata } from "next";
import type { ReactNode } from "react";
import { brand } from "@/config/brand.config";
import { legalDoc, type LegalSlug } from "@/content/legal";
import { TermsContents, type TermsSectionLink } from "./terms-contents";
import { RelatedPolicies, TermsSection } from "./terms-elements";
import { TermsHero } from "./terms-hero";

export type LegalSection = TermsSectionLink & { lead: ReactNode; body: ReactNode };

export function legalMetadata(slug: LegalSlug): Metadata {
  const doc = legalDoc(slug);
  return {
    title: doc.title,
    description: doc.summary,
    alternates: { canonical: doc.href },
    openGraph: {
      type: "website",
      siteName: brand.name,
      title: `${doc.title} · ${brand.name}`,
      description: doc.summary,
      url: doc.href,
    },
  };
}

/** The frame every legal document shares: title, contents, the text, then related documents. */
export function LegalShell({
  slug,
  intro,
  sections,
  related,
  children,
}: {
  slug: LegalSlug;
  intro: string;
  sections: readonly TermsSectionLink[];
  related: LegalSlug[];
  children: ReactNode;
}) {
  const doc = legalDoc(slug);
  return (
    <div data-smooth-anchors data-legal className="bg-[#fbfaf7]">
      <TermsHero
        title={doc.title}
        intro={intro}
        effective={doc.effective}
        updated={doc.updated}
        sections={sections.length}
      />
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:grid lg:grid-cols-[15.5rem_minmax(0,1fr)] lg:gap-x-16 lg:px-8">
        <TermsContents sections={sections} />
        <div className="min-w-0">
          {children}
          <RelatedPolicies items={related.map(legalDoc)} />
        </div>
      </div>
    </div>
  );
}

export function LegalPage({
  sections,
  ...shell
}: {
  slug: LegalSlug;
  intro: string;
  sections: LegalSection[];
  related: LegalSlug[];
}) {
  return (
    <LegalShell {...shell} sections={sections.map(({ id, title }) => ({ id, title }))}>
      {sections.map((s, i) => (
        <TermsSection key={s.id} id={s.id} index={i + 1} title={s.title} lead={s.lead}>
          {s.body}
        </TermsSection>
      ))}
    </LegalShell>
  );
}
