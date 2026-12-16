import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import {
  ArrowRightIcon,
  BellRingIcon,
  BookOpenCheckIcon,
  BuildingIcon,
  CheckIcon,
  FlagIcon,
  InboxIcon,
  LuggageIcon,
  PhoneCallIcon,
  PlaneIcon,
  ShieldAlertIcon,
  ShieldCheckIcon,
  XIcon,
} from "lucide-react";
import { brand } from "@/config/brand.config";
import { env } from "@/env";
import { getDb } from "@/db";
import { ListingCard } from "@/components/listings/listing-card";
import { getSaveStates } from "@/server/listings/save-state";
import { getRecentListings } from "@/server/listings/search";
import { photos } from "@/config/media";
import { searcherSteps, travellerSteps } from "@/content/how-it-works";
import { buttonVariants } from "@/components/ui/button";
import { HeroSearch } from "@/components/search/hero-search";
import { MemberLink } from "@/components/auth/member-link";
import { Section, SectionHeading } from "@/components/marketing/section";
import { JsonLd } from "@/components/seo/json-ld";
import { GUIDES_PATH, guideList, routeList } from "@/content/guides";
import { pageMetadata } from "@/lib/seo";
import { siteGraph } from "@/lib/structured-data";
import { cn } from "@/lib/utils";

export const metadata: Metadata = pageMetadata({
  title: `Find a traveller with luggage space on your route · ${brand.name}`,
  description:
    "Need to send something small abroad? See who’s flying your route, how many kilos they have spare and their price per kg. Or list your own unused luggage space.",
  path: "/",
  branded: true,
});

/*
 * Homepage, following the section order in spec §11.2.
 * "Popular destinations or routes" (§11.2.3) is intentionally not rendered:
 * the spec allows it only when real listing data supports it. It returns in
 * M4 once listings exist.
 */
export default function HomePage() {
  return (
    <>
      <JsonLd data={siteGraph()} />
      <Hero />
      <RecentListings />
      <HowItWorks />
      <GuidesFeature />
      <Boundaries />
      <AlertsPromo />
      <TravelHelpFeature />
      <SafetySection />
    </>
  );
}

function Hero() {
  return (
    <section className="relative isolate overflow-hidden bg-navy-deep text-white">
      <Image
        src={photos.heroWing.src}
        alt=""
        fill
        preload
        fetchPriority="high"
        sizes="100vw"
        className="-z-10 object-cover object-center"
      />
      <div
        aria-hidden="true"
        className="absolute inset-0 -z-10 bg-gradient-to-r from-navy-deep via-navy-deep/80 to-navy-deep/20"
      />
      <div
        aria-hidden="true"
        className="absolute inset-x-0 bottom-0 -z-10 h-40 bg-gradient-to-t from-navy-deep/80 to-transparent"
      />
      <div className="mx-auto max-w-7xl px-4 pt-10 pb-16 sm:px-6 sm:pt-28 sm:pb-24 lg:px-8">
        <p className="text-base font-semibold text-sky">{brand.tagline}</p>
        <h1 className="mt-4 max-w-3xl text-4xl leading-[1.05] font-extrabold sm:text-6xl lg:text-7xl">
          Find a traveller with luggage space on your route.
        </h1>
        <p className="mt-5 max-w-xl text-base leading-7 text-white/80 sm:mt-6 sm:text-lg sm:leading-8">
          Need to send something small abroad? {brand.name} shows you who’s flying your route, when,
          and the unused luggage space they’ve listed. It’s free to search, and you deal with the
          traveller directly.
        </p>
        <div className="mt-7 max-w-5xl sm:mt-10">
          <HeroSearch />
        </div>
        <p className="mt-4 text-sm text-white/60">
          Travelling soon?{" "}
          <MemberLink
            href="/register"
            memberHref="/dashboard/listings/new"
            className="font-medium text-white underline-offset-4 hover:underline"
          >
            List your spare luggage space
          </MemberLink>
        </p>
      </div>
    </section>
  );
}

function RecentListings() {
  return (
    <Section id="recent">
      <div className="flex flex-col justify-between gap-6 sm:flex-row sm:items-end">
        <SectionHeading
          eyebrow="Recently published"
          title="Luggage space, as travellers list it"
          description="Each listing shows the route, departure date, kilograms available and asking price per kg."
        />
        <Link
          href="/explore"
          className={cn(buttonVariants({ variant: "outline", size: "lg" }), "h-11 px-5")}
        >
          Browse all listings <ArrowRightIcon data-icon="inline-end" />
        </Link>
      </div>
      <Suspense
        fallback={
          <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-3" aria-hidden="true">
            {[0, 1, 2].map((i) => (
              <div key={i} className="h-56 animate-pulse rounded-2xl bg-muted" />
            ))}
          </div>
        }
      >
        <RecentListingCards />
      </Suspense>
    </Section>
  );
}

/** Only real, live listings (plus labelled samples outside production). */
async function RecentListingCards() {
  await connection();
  const listings = await getRecentListings(getDb(), {
    includeDemo: env.APP_ENV !== "production",
  });
  const now = new Date();
  const saveState = await getSaveStates(listings, "/#recent");

  if (listings.length === 0) {
    return (
      <div className="mt-10 flex flex-col items-center rounded-3xl border border-dashed border-input bg-muted/60 px-6 py-14 text-center">
        <div className="mb-5 inline-flex size-14 items-center justify-center rounded-2xl bg-white text-navy shadow-sm">
          <LuggageIcon className="size-6" aria-hidden="true" />
        </div>
        <h3 className="text-xl font-semibold text-navy">No live listings right now</h3>
        <p className="mt-2 max-w-md text-muted-foreground">
          New listings appear here as soon as travellers publish them. Flying soon with luggage
          space you won’t use? Yours could be the first.
        </p>
        <Link
          href="/dashboard/listings/new"
          className={cn(buttonVariants({ size: "lg" }), "mt-6 h-11 px-5")}
        >
          Post a listing
        </Link>
      </div>
    );
  }

  return (
    <ul className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
      {listings.map((l) => (
        <li key={l.id}>
          <ListingCard listing={l} now={now} save={saveState(l.id)} />
        </li>
      ))}
    </ul>
  );
}

function HowItWorks() {
  return (
    <Section tone="muted" id="how-it-works">
      <SectionHeading
        eyebrow="How it works"
        title="How to list or find spare luggage space"
        description={`${brand.name} connects people through listings. Every arrangement is made directly between users.`}
        align="center"
      />
      <div className="mt-14 grid gap-8 lg:grid-cols-2">
        <StepsCard title="If you have luggage space to spare" steps={travellerSteps} />
        <StepsCard title="If you’re looking for luggage space" steps={searcherSteps} />
      </div>
      <div className="mt-10 text-center">
        <Link
          href="/how-it-works"
          className="inline-flex items-center gap-1.5 font-semibold text-navy underline-offset-4 hover:underline"
        >
          Read how it works, step by step <ArrowRightIcon className="size-4" aria-hidden="true" />
        </Link>
      </div>
    </Section>
  );
}

function StepsCard({
  title,
  steps,
}: {
  title: string;
  steps: typeof travellerSteps | typeof searcherSteps;
}) {
  return (
    <div className="rounded-3xl border bg-card p-6 shadow-sm sm:p-8">
      <h3 className="text-lg font-semibold text-navy">{title}</h3>
      <ol className="mt-6 space-y-6">
        {steps.map((step, i) => (
          <li key={step.title} className="flex gap-4">
            <div className="relative flex size-11 shrink-0 items-center justify-center rounded-xl bg-sky-mist text-navy">
              <step.icon className="size-5" aria-hidden="true" />
              <span className="absolute -top-1.5 -right-1.5 flex size-5 items-center justify-center rounded-full bg-navy text-[11px] font-bold text-white">
                {i + 1}
              </span>
            </div>
            <div>
              <p className="font-semibold text-navy">{step.title}</p>
              <p className="mt-1 text-sm leading-6 text-muted-foreground">{step.body}</p>
            </div>
          </li>
        ))}
      </ol>
    </div>
  );
}

/** Into the sourced guides and route pages. */
function GuidesFeature() {
  return (
    <Section>
      <div className="flex flex-col justify-between gap-6 sm:flex-row sm:items-end">
        <SectionHeading
          eyebrow="Know before you send or carry"
          title="Rules and options, with sources"
          description="Some airlines don’t allow passengers to carry items for other people. Check yours, and compare every way to send something."
        />
        <Link
          href={GUIDES_PATH}
          className={cn(buttonVariants({ variant: "outline", size: "lg" }), "h-11 px-5")}
        >
          All guides <ArrowRightIcon data-icon="inline-end" />
        </Link>
      </div>
      <ul className="mt-10 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {[...guideList, ...routeList].map((g) => (
          <li key={g.path}>
            <Link
              href={g.path}
              className="group flex h-full items-center gap-3 rounded-2xl border bg-card px-5 py-4 font-semibold text-navy transition-colors hover:border-sky hover:bg-sky-mist/50"
            >
              <span className="flex-1">{g.heading}</span>
              <ArrowRightIcon
                className="size-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5"
                aria-hidden="true"
              />
            </Link>
          </li>
        ))}
      </ul>
    </Section>
  );
}

function Boundaries() {
  const does = [
    "Lets travellers publish listings about their journey",
    "Helps visitors search and filter listings by route, date and price",
    "Shows only the contact methods each publisher consents to",
    "Reviews reports and removes listings that break the rules",
  ];
  const doesNot = [
    "Receive, inspect, store, carry or deliver any goods or baggage",
    "Act as an airline, courier, freight forwarder, customs broker or travel agent",
    "Sell airline tickets or extra baggage allowance for your own flight",
    "Hold payments between users or guarantee any arrangement",
    "Verify identities, flights or baggage allowances unless clearly stated",
  ];
  return (
    <Section>
      <div className="grid gap-12 lg:grid-cols-[0.9fr_1.1fr] lg:items-center">
        <SectionHeading
          eyebrow="Why use the platform"
          title="Clear about what we do, and what we don’t"
          description={`${brand.name} is a listing and discovery service. Knowing exactly where our role ends helps you make informed decisions.`}
        />
        <div className="grid gap-4 sm:grid-cols-2">
          <BoundaryList title={`${brand.name} does`} items={does} positive />
          <BoundaryList title={`${brand.name} does not`} items={doesNot} />
        </div>
      </div>
    </Section>
  );
}

function BoundaryList({
  title,
  items,
  positive = false,
}: {
  title: string;
  items: string[];
  positive?: boolean;
}) {
  const Icon = positive ? CheckIcon : XIcon;
  return (
    <div className={cn("rounded-3xl border p-6", positive ? "bg-sky-mist/60" : "bg-card")}>
      <h3 className="font-semibold text-navy">{title}</h3>
      <ul className="mt-4 space-y-3">
        {items.map((item) => (
          <li key={item} className="flex gap-3 text-sm leading-6 text-muted-foreground">
            <span
              className={cn(
                "mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full",
                positive ? "bg-navy text-white" : "bg-muted text-navy",
              )}
            >
              <Icon className="size-3" aria-hidden="true" />
            </span>
            {item}
          </li>
        ))}
      </ul>
    </div>
  );
}

function AlertsPromo() {
  return (
    <Section tone="navy">
      <div className="grid items-center gap-12 lg:grid-cols-2">
        <SectionHeading
          tone="navy"
          eyebrow="Saved searches & alerts"
          title="Never miss a journey on your route"
          description="Save a search with your route, dates and price range. We’ll email you when a matching listing is published, once per listing and never more."
        />
        <div className="rounded-3xl border border-white/10 bg-white/5 p-6 backdrop-blur-sm sm:p-8">
          <div className="flex items-start gap-4">
            <div className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-sky text-navy-deep">
              <BellRingIcon className="size-5" aria-hidden="true" />
            </div>
            <div>
              <p className="font-semibold">How alerts work</p>
              <ul className="mt-3 space-y-2 text-sm leading-6 text-white/75">
                <li>Name your search and set flexible dates</li>
                <li>Choose instant emails or a daily summary</li>
                <li>Pause, edit or delete alerts at any time</li>
              </ul>
            </div>
          </div>
          <MemberLink
            href="/register"
            memberHref="/dashboard/alerts"
            memberChildren="Manage your alerts"
            className={cn(
              buttonVariants({ size: "lg" }),
              "mt-8 h-11 w-full bg-sky px-5 text-navy-deep hover:bg-sky/85 sm:w-auto",
            )}
          >
            Create a free account
          </MemberLink>
        </div>
      </div>
    </Section>
  );
}

function TravelHelpFeature() {
  const topics = [
    { icon: PhoneCallIcon, label: "Emergency guidance", href: "/help/in-an-emergency" },
    { icon: BuildingIcon, label: "Embassy & consular help", href: "/help#embassy-help" },
    { icon: PlaneIcon, label: "Airline & airport links", href: "/help/airline-and-airport-help" },
    { icon: InboxIcon, label: "Lost or delayed baggage", href: "/help/lost-or-delayed-baggage" },
    { icon: BookOpenCheckIcon, label: "Pre-flight checklists", href: "/help/pre-flight-checklist" },
    {
      icon: LuggageIcon,
      label: "Carrying items for others",
      href: "/help/carrying-items-for-others",
    },
    { icon: ShieldCheckIcon, label: "Travel safety", href: "/help/travel-safety" },
    {
      icon: BuildingIcon,
      label: "Customs & entry rules",
      href: "/help/entry-customs-and-travel-advice",
    },
  ];
  return (
    <Section>
      <div className="grid items-center gap-12 lg:grid-cols-2">
        <div className="relative aspect-[4/3] overflow-hidden rounded-3xl bg-navy">
          <Image
            src={photos.airportGate.src}
            alt={photos.airportGate.alt}
            fill
            sizes="(min-width: 1024px) 50vw, 100vw"
            className="object-cover"
          />
        </div>
        <div>
          <SectionHeading
            eyebrow="Travel Help Centre"
            title="Useful when it matters, free for everyone"
            description="Practical travel resources with links to official sources. No account or payment needed."
          />
          <ul className="mt-8 grid gap-3 sm:grid-cols-2">
            {topics.map(({ icon: Icon, label, href }) => (
              <li key={label}>
                <Link
                  href={href}
                  className="group flex items-center gap-3 rounded-xl border bg-card px-4 py-3 text-sm font-medium text-navy transition-colors hover:border-sky hover:bg-sky-mist/50"
                >
                  <Icon className="size-4 text-sky" aria-hidden="true" />
                  <span className="flex-1">{label}</span>
                  <ArrowRightIcon
                    className="size-4 text-muted-foreground transition-transform group-hover:translate-x-0.5"
                    aria-hidden="true"
                  />
                </Link>
              </li>
            ))}
          </ul>
          <Link
            href="/help"
            className={cn(buttonVariants({ variant: "outline", size: "lg" }), "mt-8 h-11 px-5")}
          >
            Visit Travel Help <ArrowRightIcon data-icon="inline-end" />
          </Link>
        </div>
      </div>
    </Section>
  );
}

function SafetySection() {
  const rules = [
    {
      icon: ShieldAlertIcon,
      title: "Follow the law and airline rules",
      body: "Customs, import and airline baggage rules apply to every journey. Prohibited or restricted goods must never be advertised or arranged.",
    },
    {
      icon: LuggageIcon,
      title: "Never carry unknown items",
      body: "Don’t accept anything without independently understanding exactly what it is and the rules that apply to it.",
    },
    {
      icon: FlagIcon,
      title: "Report anything suspicious",
      body: "If a listing looks wrong, report it. We review reports and can remove listings or suspend accounts.",
    },
  ];
  return (
    <Section tone="muted">
      <SectionHeading
        eyebrow="Safety & responsible use"
        title="Travel responsibly"
        description="A confirmed email address doesn’t guarantee anyone’s safety. Use your judgement and read our guidelines."
        align="center"
      />
      <div className="mt-12 grid gap-6 md:grid-cols-3">
        {rules.map(({ icon: Icon, title, body }) => (
          <div key={title} className="rounded-3xl border bg-card p-6">
            <div className="mb-4 inline-flex size-11 items-center justify-center rounded-xl bg-sky-mist text-navy">
              <Icon className="size-5" aria-hidden="true" />
            </div>
            <h3 className="font-semibold text-navy">{title}</h3>
            <p className="mt-2 text-sm leading-6 text-muted-foreground">{body}</p>
          </div>
        ))}
      </div>
      <div className="mt-10 flex flex-wrap justify-center gap-3">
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
    </Section>
  );
}
