import type { ReactNode } from "react";
import { TriangleAlertIcon } from "lucide-react";
import { PageHero, Prose } from "@/components/marketing/page-hero";
import { Section } from "@/components/marketing/section";

/** Date the current drafts were prepared. Update when a lawyer revises them. */
export const LEGAL_DRAFT_DATE = "9 December 2026";

export function LegalDocument({
  title,
  description,
  children,
}: {
  title: string;
  description: string;
  children: ReactNode;
}) {
  return (
    <>
      <PageHero eyebrow="Legal" title={title} description={description} />
      <Section>
        <div
          role="note"
          className="mb-10 flex max-w-3xl gap-3 rounded-2xl border border-amber-300 bg-amber-50 p-5 text-sm leading-6 text-amber-950"
        >
          <TriangleAlertIcon className="mt-0.5 size-5 shrink-0 text-amber-600" aria-hidden="true" />
          <p>
            <strong>Draft, pending legal review.</strong> This document is a working draft prepared
            on {LEGAL_DRAFT_DATE}. It has not yet been reviewed by a qualified lawyer and will
            change before launch.
          </p>
        </div>
        <Prose>{children}</Prose>
      </Section>
    </>
  );
}
