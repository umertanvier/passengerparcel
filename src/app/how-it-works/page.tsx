import type { Metadata } from "next";
import type { ReactNode } from "react";
import Image from "next/image";
import Link from "next/link";
import { brand } from "@/config/brand.config";
import { photos } from "@/config/media";
import { searcherSteps, travellerSteps } from "@/content/how-it-works";
import { ArrowRightIcon } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { PageHero } from "@/components/marketing/page-hero";
import { Section, SectionHeading } from "@/components/marketing/section";
import { pageMetadata } from "@/lib/seo";
import { cn } from "@/lib/utils";

export const metadata: Metadata = pageMetadata({
  title: "Luggage sharing: how to list or find unused luggage space",
  description: `How luggage sharing works on ${brand.name}: list your unused baggage allowance, or find a traveller with space on any route. What it costs and what to check.`,
  path: "/how-it-works",
});

const textLink = "font-medium text-navy underline decoration-sky underline-offset-4";

const faqs: { q: string; a: ReactNode }[] = [
  {
    q: "What is luggage sharing?",
    a: "It’s when a traveller with spare room in their checked baggage lets someone else use it. The traveller lists the route, date and kilograms they have free, and someone who needs space on that route gets in touch. The two of them agree the details directly.",
  },
  {
    q: "What is unused luggage allowance?",
    a: "Many airline tickets include checked baggage, limited by weight, by number of bags, or both. When a traveller packs less than that, the rest goes unused. Here they can list that spare space, in kilograms, for one route and one departure date.",
  },
  {
    q: "Is this the same as buying extra baggage from an airline?",
    a: (
      <>
        No. We don’t sell airline baggage allowance, and nothing here adds weight to your own
        ticket. If your own bags are over the limit, ask your airline. {brand.name} helps you find a
        traveller who has space in their own luggage. See{" "}
        <Link href="/help#baggage-allowance" className={textLink}>
          how baggage allowance works
        </Link>
        .
      </>
    ),
  },
  {
    q: "Can I sell my unused luggage space?",
    a: (
      <>
        You can list space that your airline allows you to use in this way, and set your own asking
        price per kg. Airlines have different rules about carrying goods for other people, so check
        yours first, along with customs rules at both ends. A listing must never help anyone avoid
        baggage fees, customs duties or security checks. The{" "}
        <Link href="/legal/listing-rules" className={textLink}>
          Listing Rules
        </Link>{" "}
        explain what a listing needs.
      </>
    ),
  },
  {
    q: "How do I send something with a traveller?",
    a: (
      <>
        <Link href="/explore" className={textLink}>
          Search your route
        </Link>
        , choose a trip with a suitable date and enough space, and tell the traveller exactly what
        the item is. If you both agree, let them open and check it before they take it. Their
        airline must allow it, and it has to meet customs rules at both ends. Read our{" "}
        <Link href="/safety" className={textLink}>
          safety guidelines
        </Link>{" "}
        first.
      </>
    ),
  },
  {
    q: "Which countries and routes can I use?",
    a: "Most of them. Listings are open in most countries, and you can search by city or by country. It isn’t limited to particular routes.",
  },
  {
    q: "Can I look for luggage space on one particular route?",
    a: (
      <>
        Yes.{" "}
        <Link href="/explore" className={textLink}>
          Search by city or country
        </Link>
        , then narrow it by date, kilograms and price. If nobody is travelling that way yet, save
        the search with a free account and we’ll email you when a matching listing is published.
      </>
    ),
  },
  {
    q: "Does it cost anything to search?",
    a: (
      <>
        No. Searching, viewing listings and the Travel Help Centre are free. Travellers pay one fee
        to publish a listing, shown in full before payment, except during a free trial. See{" "}
        <Link href="/legal/fees" className={textLink}>
          how the listing fee works
        </Link>
        .
      </>
    ),
  },
  {
    q: `Does ${brand.name} handle the goods or the payment between users?`,
    a: `No. ${brand.name} only publishes and promotes listings. It never receives, inspects, carries or delivers anything, and it doesn’t hold or transfer money between users.`,
  },
  {
    q: "Are travellers verified?",
    a: "Accounts confirm an email address. That doesn’t verify identity, flights or baggage allowance, and it doesn’t guarantee safety. Use your own judgement.",
  },
  {
    q: "When does a listing disappear?",
    a: "Listings expire automatically after the departure date. Travellers can also pause or close a listing earlier.",
  },
  {
    q: "What can’t be listed?",
    a: (
      <>
        Anything unlawful, including prohibited or restricted goods, or anything that helps avoid
        customs, airline rules or security checks. See the{" "}
        <Link href="/legal/prohibited-items" className={textLink}>
          full list of prohibited items
        </Link>
        .
      </>
    ),
  },
];

export default function HowItWorksPage() {
  return (
    <>
      <PageHero
        eyebrow="How it works"
        title="How to list or find unused luggage space"
        description={`Travellers publish the space they won’t use. Others find it by route and date, and get in touch directly. Here’s how each side uses ${brand.name}.`}
      />
      <Section>
        <div className="grid gap-16 lg:grid-cols-2">
          <StepList
            title="If you have luggage space to spare"
            steps={travellerSteps}
            href="/dashboard/listings/new"
            action="List your spare space"
          />
          <StepList
            title="If you’re looking for luggage space"
            steps={searcherSteps}
            href="/explore"
            action="Search by route and date"
          />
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
                href="/legal/prohibited-items"
                className={cn(buttonVariants({ variant: "outline", size: "lg" }), "h-11 px-5")}
              >
                Prohibited items policy
              </Link>
            </div>
            <p className="mt-6 leading-7 text-muted-foreground">
              Thinking of carrying something for another person? Read{" "}
              <Link href="/help/carrying-items-for-others" className={textLink}>
                what to check before you agree
              </Link>
              .
            </p>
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
              <div className="mt-3 leading-7 text-muted-foreground">{f.a}</div>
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
  href,
  action,
}: {
  title: string;
  steps: typeof travellerSteps | typeof searcherSteps;
  href: string;
  action: string;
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
      <Link
        href={href}
        className={cn(textLink, "mt-8 inline-flex items-center gap-1.5 font-semibold")}
      >
        {action} <ArrowRightIcon className="size-4" aria-hidden="true" />
      </Link>
    </div>
  );
}
