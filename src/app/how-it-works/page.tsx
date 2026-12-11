import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { brand } from "@/config/brand.config";
import { photos } from "@/config/media";
import { searcherSteps, travellerSteps } from "@/content/how-it-works";
import { buttonVariants } from "@/components/ui/button";
import { PageHero } from "@/components/marketing/page-hero";
import { Section, SectionHeading } from "@/components/marketing/section";
import { cn } from "@/lib/utils";

export const metadata: Metadata = {
  title: "How it works",
  description: `How travellers publish listings and how visitors search and contact them on ${brand.name}.`,
};

const faqs = [
  {
    q: "Does it cost anything to search?",
    a: "No. Searching, viewing listings and the Travel Help Centre are free. Travellers pay a small fee to publish a listing, and the fee is shown in full before payment.",
  },
  {
    q: `Does ${brand.name} handle the goods or the payment between users?`,
    a: `No. ${brand.name} only publishes and promotes listings. It never receives, inspects, carries or delivers anything, and it doesn’t hold or transfer money between users.`,
  },
  {
    q: "Are travellers verified?",
    a: "Accounts confirm an email address, and may confirm a phone number. That doesn’t verify identity, flights or baggage allowance, and it doesn’t guarantee safety. Use your own judgement.",
  },
  {
    q: "When does a listing disappear?",
    a: "Listings expire automatically after the departure date. Travellers can also pause or close a listing earlier.",
  },
  {
    q: "What can’t be listed?",
    a: "Anything unlawful, including prohibited or restricted goods, or anything that helps avoid customs, airline rules or security checks. See the Prohibited Content policy.",
  },
];

export default function HowItWorksPage() {
  return (
    <>
      <PageHero
        eyebrow="How it works"
        title="Publish a journey. Find a journey. Connect directly."
        description={`${brand.name} is a listing and discovery platform. Here’s how each side uses it.`}
      />
      <Section>
        <div className="grid gap-16 lg:grid-cols-2">
          <StepList title="For travellers" steps={travellerSteps} />
          <StepList title="For searchers" steps={searcherSteps} />
        </div>
      </Section>
      <Section tone="muted">
        <div className="grid items-center gap-12 lg:grid-cols-2">
          <div>
            <SectionHeading
              eyebrow="Our role"
              title="We provide the listings. You make the arrangements."
              description={`Any arrangement is made directly between users, outside ${brand.name}. You’re responsible for following the law, customs requirements and your airline’s rules.`}
            />
            <div className="mt-8 flex flex-wrap gap-3">
              <Link href="/safety" className={cn(buttonVariants({ size: "lg" }), "h-11 px-5")}>
                Safety guidelines
              </Link>
              <Link
                href="/legal/prohibited-content"
                className={cn(buttonVariants({ variant: "outline", size: "lg" }), "h-11 px-5")}
              >
                Prohibited content
              </Link>
            </div>
          </div>
          <div className="relative aspect-[3/2] overflow-hidden rounded-3xl bg-navy">
            <Image
              src={photos.terminalHall.src}
              alt={photos.terminalHall.alt}
              fill
              sizes="(min-width: 1024px) 50vw, 100vw"
              className="object-cover"
            />
          </div>
        </div>
      </Section>
      <Section>
        <SectionHeading title="Frequently asked questions" align="center" />
        <div className="mx-auto mt-10 max-w-3xl divide-y rounded-3xl border">
          {faqs.map((f) => (
            <details key={f.q} className="group p-6 [&_summary::-webkit-details-marker]:hidden">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-4 font-semibold text-navy">
                {f.q}
                <span
                  aria-hidden="true"
                  className="text-xl text-sky-ink transition-transform group-open:rotate-45"
                >
                  +
                </span>
              </summary>
              <p className="mt-3 leading-7 text-muted-foreground">{f.a}</p>
            </details>
          ))}
        </div>
      </Section>
    </>
  );
}

function StepList({
  title,
  steps,
}: {
  title: string;
  steps: typeof travellerSteps | typeof searcherSteps;
}) {
  return (
    <div>
      <h2 className="text-2xl font-bold text-navy">{title}</h2>
      <ol className="mt-8 space-y-8 border-l-2 border-sky-mist pl-8">
        {steps.map((step, i) => (
          <li key={step.title} className="relative">
            <span className="absolute top-0 -left-[49px] flex size-8 items-center justify-center rounded-full bg-navy text-sm font-bold text-white ring-4 ring-white">
              {i + 1}
            </span>
            <p className="flex items-center gap-2 font-semibold text-navy">
              <step.icon className="size-4 text-sky" aria-hidden="true" /> {step.title}
            </p>
            <p className="mt-2 leading-7 text-muted-foreground">{step.body}</p>
          </li>
        ))}
      </ol>
    </div>
  );
}
