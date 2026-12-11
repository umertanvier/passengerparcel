import type { Metadata } from "next";
import { FlagIcon, LifeBuoyIcon, MailIcon, RefreshCcwIcon } from "lucide-react";
import { brand } from "@/config/brand.config";
import { PageHero } from "@/components/marketing/page-hero";
import { Section } from "@/components/marketing/section";

export const metadata: Metadata = {
  title: "Contact & support",
  description: `Contact the ${brand.name} team, report a listing or report outdated information.`,
};

const channels = [
  {
    id: "support",
    icon: LifeBuoyIcon,
    title: "General support",
    body: "Questions about your account, listings, payments or anything else.",
    subject: "Support request",
  },
  {
    id: "report",
    icon: FlagIcon,
    title: "Report a listing or user",
    body: "Tell us about anything suspicious, misleading or that breaks our rules. Include the listing link if you have it. You can also use “Report this listing” on any listing page.",
    subject: "Report a listing",
  },
  {
    id: "outdated",
    icon: RefreshCcwIcon,
    title: "Report outdated information",
    body: "Spotted an incorrect phone number or broken link in Travel Help? Let us know and we’ll review it.",
    subject: "Outdated Travel Help information",
  },
];

export default function ContactPage() {
  return (
    <>
      <PageHero
        eyebrow="Contact"
        title="How can we help?"
        description="We read every message. In an emergency, contact local emergency services instead. We can’t dispatch help."
      />
      <Section>
        <div className="grid gap-6 md:grid-cols-3">
          {channels.map(({ id, icon: Icon, title, body, subject }) => (
            <div
              key={id}
              id={id}
              className="flex scroll-mt-24 flex-col rounded-3xl border bg-card p-6"
            >
              <div className="mb-4 inline-flex size-11 items-center justify-center rounded-xl bg-sky-mist text-navy">
                <Icon className="size-5" aria-hidden="true" />
              </div>
              <h2 className="text-lg font-semibold text-navy">{title}</h2>
              <p className="mt-2 flex-1 text-sm leading-6 text-muted-foreground">{body}</p>
              <a
                href={`mailto:${brand.supportEmail}?subject=${encodeURIComponent(subject)}`}
                className="mt-6 inline-flex items-center gap-2 text-sm font-semibold text-navy underline-offset-4 hover:underline"
              >
                <MailIcon className="size-4 text-sky" aria-hidden="true" /> Email us
              </a>
            </div>
          ))}
        </div>
      </Section>
    </>
  );
}
