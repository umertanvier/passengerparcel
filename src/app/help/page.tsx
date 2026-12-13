import type { Metadata } from "next";
import { Suspense, type ReactNode } from "react";
import Image from "next/image";
import Link from "next/link";
import { io } from "next/cache";
import {
  ArrowDownIcon,
  ArrowRightIcon,
  ArrowUpRightIcon,
  BookOpenIcon,
  BriefcaseIcon,
  CheckIcon,
  ClipboardCheckIcon,
  FileTextIcon,
  LuggageIcon,
  type LucideIcon,
  MessagesSquareIcon,
  PackageCheckIcon,
  PackageSearchIcon,
  PhoneCallIcon,
  PlaneIcon,
  PlusIcon,
  ScaleIcon,
  ShieldCheckIcon,
  ShieldPlusIcon,
} from "lucide-react";
import { EmergencyDirectory } from "@/components/help/emergency-directory";
import { HelpLinkList } from "@/components/help/help-link-list";
import { HelpNav } from "@/components/help/help-nav";
import { HelpSearch, HelpSearchGuides } from "@/components/help/help-search";
import { OfflineReady } from "@/components/help/offline-ready";
import { TravelChecklist } from "@/components/help/travel-checklist";
import { brand } from "@/config/brand.config";
import { photos } from "@/config/media";
import {
  cabinOrHold,
  checklist,
  customsTopics,
  delayedBag,
  flightTopics,
  guidanceTopics,
  helpSearchEntries,
  helpSections,
  type HelpTopic,
  LINKS_CHECKED,
  listingTopic,
  officialSources,
  popularSearches,
  tips,
} from "@/content/travel-help";
import { getDb } from "@/db";
import { describeServices, URGENT_SERVICES } from "@/lib/help";
import { cn } from "@/lib/utils";
import {
  listEmergencyDirectory,
  listPublishedArticles,
  listWorldwideLinks,
} from "@/server/help/service";

const description =
  "Free travel help: a checklist to tick off, baggage and customs basics, delayed luggage, smart travel tips and links to official sources. No account needed.";

export const metadata: Metadata = {
  title: "Travel Help Centre",
  description,
  alternates: { canonical: "/help" },
  openGraph: {
    type: "website",
    siteName: brand.name,
    title: `Travel Help Centre · ${brand.name}`,
    description,
    url: "/help",
  },
};

const shell = "mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8";
const sectionTitle =
  "font-extrabold tracking-[-0.045em] text-balance text-[2.5rem]/[1] sm:text-6xl/[0.98]";
/** Clears the site header and the topic bar when a link jumps here. */
const anchor = "scroll-mt-36";

export default function HelpPage() {
  return (
    <div data-smooth-anchors className="bg-[#fbfaf7] text-navy">
      <Hero />
      <HelpNav sections={helpSections} />
      <section
        id="emergency-numbers"
        aria-labelledby="emergency-title"
        className={cn(shell, anchor, "pt-20 sm:pt-28")}
      >
        {/* Older links to this section used #countries. */}
        <span id="countries" className={anchor} />
        <div className="grid gap-6 lg:grid-cols-2 lg:gap-20">
          <h2 id="emergency-title" className={sectionTitle}>
            Emergency numbers
          </h2>
          <p className="max-w-xl text-lg leading-8 text-navy/85 lg:pt-2">
            In an emergency, contact the local authorities directly. {brand.name} doesn’t dispatch
            emergency services and can’t send help.
          </p>
        </div>
        <Suspense fallback={<div className="min-h-[26rem]" aria-busy="true" />}>
          <Directory />
        </Suspense>
      </section>
      <BeforeYouTravel />
      <AirportAndFlight />
      <Customs />
      <SmartTravel />
      <UsingPassengerParcel />
      <section
        id="guides"
        aria-labelledby="guides-title"
        className={cn(shell, anchor, "py-20 sm:py-28")}
      >
        <h2 id="guides-title" className={sectionTitle}>
          Guides and checklists
        </h2>
        <p className="mt-5 max-w-xl text-lg leading-8 text-navy/80">
          Longer reads for when you need the detail.
        </p>
        <Suspense fallback={<div className="min-h-[40rem]" aria-busy="true" />}>
          <Guides />
        </Suspense>
      </section>
      <OfficialSources />
    </div>
  );
}

/* ---------------------------------------------------------------- Hero --- */

const quickLinks: { href: string; label: string; icon: LucideIcon }[] = [
  { href: "#emergency-numbers", label: "Emergency numbers", icon: PhoneCallIcon },
  { href: "#before-you-travel", label: "Pack and prepare", icon: ClipboardCheckIcon },
  { href: "#baggage-allowance", label: "Baggage and weight", icon: LuggageIcon },
  { href: "#delayed-or-lost-luggage", label: "My bag is missing", icon: PackageSearchIcon },
  { href: "#customs", label: "Customs rules", icon: ScaleIcon },
  { href: "#using-passengerparcel", label: "Reading a listing", icon: MessagesSquareIcon },
];

function Hero() {
  return (
    <section className="relative isolate overflow-clip bg-navy-deep text-white">
      <div className="absolute inset-x-0 top-0 -z-10 h-80 lg:right-0 lg:left-auto lg:h-[47rem] lg:w-[46%]">
        <Image
          src={photos.suitcaseAtWindow.src}
          alt=""
          fill
          preload
          fetchPriority="high"
          sizes="(min-width: 1024px) 46vw, 100vw"
          className="object-cover object-[50%_82%] lg:object-[50%_70%]"
        />
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-[linear-gradient(to_top,var(--navy-deep),rgba(7,20,40,0.45)_60%,rgba(7,20,40,0.25))] lg:bg-[linear-gradient(to_top,var(--navy-deep),transparent_22%),linear-gradient(to_right,var(--navy-deep),rgba(7,20,40,0.15)_45%,transparent)]"
        />
      </div>
      <div className={cn(shell, "pt-44 pb-14 sm:pt-52 sm:pb-16 lg:py-20")}>
        <div className="lg:min-h-[35rem] lg:w-[54%] lg:pr-6">
          <p className="text-base font-semibold text-white lg:text-sky">Travel Help Centre</p>
          <h1 className="mt-3 text-[clamp(3.25rem,7.4vw,6.5rem)] leading-[0.9] font-extrabold tracking-[-0.055em]">
            Know before <span className="block">you go.</span>
          </h1>
          <p className="mt-6 max-w-lg text-lg leading-8 text-white/85">
            Clear answers on packing, airports, customs and sharing luggage space, with links to the
            official sources that have the final word.
          </p>
          <div className="mt-8 max-w-xl">
            <HelpSearch entries={helpSearchEntries} popular={popularSearches}>
              <QuickLinks />
            </HelpSearch>
            <Suspense fallback={null}>
              <GuideEntries />
            </Suspense>
          </div>
          <p className="mt-8 max-w-xl text-sm leading-6 text-white/75">
            Free for everyone, no account needed. General travel information only. Not medical,
            legal or immigration advice.
          </p>
        </div>
      </div>
    </section>
  );
}

async function Directory() {
  await io();
  return <EmergencyDirectory countries={await listEmergencyDirectory(getDb())} now={new Date()} />;
}

/** Adds guides and countries from the database to the search, without holding up the search box. */
async function GuideEntries() {
  await io();
  const db = getDb();
  const [articles, countries] = await Promise.all([
    listPublishedArticles(db),
    listEmergencyDirectory(db),
  ]);
  const numbers = countries
    .filter((c) => c.numbers.length > 0)
    .map((c) => ({
      href: `/help/countries/${c.code.toLowerCase()}`,
      title: `Emergency numbers: ${c.name}`,
      summary: c.numbers
        .filter((n) => n.services.some((s) => URGENT_SERVICES.includes(s)))
        .map((n) => `${n.number} (${describeServices(n.services).toLowerCase()})`)
        .join(" · "),
      keywords: "police ambulance fire emergency number",
      text: "",
      section: "Emergency numbers",
    }));
  return (
    <HelpSearchGuides
      entries={[
        ...numbers,
        ...articles.map((a) => ({
          href: `/help/${a.slug}`,
          title: a.title,
          summary: a.summary,
          keywords: a.slug.replaceAll("-", " "),
          // Markdown symbols and link addresses would only add noise.
          text: a.body.replace(/\]\([^)]*\)/g, " ").replace(/[#>*[\]]/g, " "),
          section: "Guide",
        })),
      ]}
    />
  );
}

function QuickLinks() {
  return (
    <nav aria-label="Popular topics" className="mt-5">
      <ul className="grid grid-cols-2 gap-x-6 border-t border-white/15 sm:gap-x-10">
        {quickLinks.map(({ href, label, icon: Icon }) => (
          <li key={href} className="border-b border-white/15">
            <a
              href={href}
              className="group/q flex min-h-14 items-center gap-3 text-[15px] leading-5 font-semibold text-white transition-colors hover:text-sky sm:text-base"
            >
              <Icon aria-hidden="true" className="size-5 shrink-0 text-sky" />
              <span className="flex-1">{label}</span>
              <ArrowDownIcon
                aria-hidden="true"
                className="hidden size-4 text-white/50 transition-transform duration-300 group-hover/q:translate-y-1 group-hover/q:text-sky sm:block"
              />
            </a>
          </li>
        ))}
      </ul>
    </nav>
  );
}

/* --------------------------------------------------- Before you travel --- */

function BeforeYouTravel() {
  return (
    <section
      id="before-you-travel"
      aria-labelledby="before-title"
      className={cn(shell, anchor, "py-20 sm:py-28 lg:grid lg:grid-cols-[5fr_7fr] lg:gap-20")}
    >
      <div className="lg:sticky lg:top-40 lg:self-start">
        <h2 id="before-title" className={cn(sectionTitle, "lg:text-5xl/[1] xl:text-6xl/[0.98]")}>
          Pack your bag. <span className="block">Clear your head.</span>
        </h2>
        <p className="mt-6 max-w-md text-lg leading-8 text-navy/80">
          Work through it in your own time. Tick things off as you go and come back to it later.
        </p>
        <div className="relative mt-10 hidden aspect-[3/2] overflow-clip bg-navy lg:block">
          <Image
            src={photos.packing.src}
            alt={photos.packing.alt}
            fill
            sizes="(min-width: 1024px) 34rem, 1px"
            className="object-cover"
          />
        </div>
      </div>
      <div className="mt-12 lg:mt-2">
        <TravelChecklist groups={checklist} />
      </div>
    </section>
  );
}

/* -------------------------------------------------- Airport and flight --- */

function AirportAndFlight() {
  return (
    <section id="airport-and-flight" aria-labelledby="airport-title" className={anchor}>
      <div className="bg-white py-20 sm:py-28">
        <div className={shell}>
          <h2 id="airport-title" className={cn(sectionTitle, "max-w-3xl")}>
            From bag drop to baggage belt
          </h2>

          <div id={cabinOrHold.id} className={cn(anchor, "mt-14 sm:mt-20")}>
            <div className="flex flex-col gap-2 lg:flex-row lg:items-baseline lg:justify-between lg:gap-10">
              <h3 className="text-2xl font-bold tracking-[-0.025em] sm:text-3xl">
                {cabinOrHold.title}
              </h3>
              <p className="max-w-xl text-base leading-7 text-navy/80">{cabinOrHold.summary}</p>
            </div>
            <div className="mt-8 grid lg:grid-cols-[5fr_5fr_4fr]">
              {cabinOrHold.columns.map((c, i) => (
                <div
                  key={c.title}
                  className={cn(
                    "p-7 sm:p-9",
                    ["bg-navy text-white", "bg-[#cfe8f8]", "border border-navy/20 bg-white"][i],
                  )}
                >
                  <p className={cn("text-base", i === 0 ? "text-sky" : "text-navy/80")}>{c.note}</p>
                  <h4 className="mt-1 text-3xl font-extrabold tracking-[-0.035em] sm:text-4xl">
                    {c.title}
                  </h4>
                  <ul className="mt-6 space-y-3 text-base leading-7">
                    {c.items.map((item) => (
                      <li key={item}>{item}</li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          </div>

          <div className="mt-20 grid gap-x-14 gap-y-14 md:grid-cols-2 lg:grid-cols-3">
            {Object.values(flightTopics).map((t) => (
              <TopicText key={t.id} topic={t} />
            ))}
          </div>
        </div>
      </div>

      <div id={delayedBag.id} className="scroll-mt-28 bg-navy text-white lg:grid lg:grid-cols-2">
        <div className="relative min-h-72 overflow-clip sm:min-h-96">
          <Image
            src={photos.baggageClaim.src}
            alt={photos.baggageClaim.alt}
            fill
            sizes="(min-width: 1024px) 50vw, 100vw"
            className="about-drift object-cover object-[60%_50%]"
          />
        </div>
        <div className="px-4 py-14 sm:px-6 sm:py-20 lg:px-14 xl:px-20">
          <h3 className="text-4xl leading-none font-extrabold tracking-[-0.04em] sm:text-5xl">
            {delayedBag.title}
          </h3>
          <p className="mt-4 max-w-lg text-lg leading-8 text-white/85">{delayedBag.summary}</p>
          <ol className="mt-8 max-w-xl">
            {delayedBag.points.map((p, i) => (
              <li key={p} className="flex gap-5 border-t border-white/20 py-5">
                <span
                  aria-hidden="true"
                  className="w-6 shrink-0 font-heading text-2xl leading-7 font-bold text-sky"
                >
                  {i + 1}
                </span>
                <span className="text-base leading-7">{p}</span>
              </li>
            ))}
          </ol>
          <ArrowLink href="/help/lost-or-delayed-baggage" className="mt-4 text-white">
            Read the full baggage guide
          </ArrowLink>
        </div>
      </div>
    </section>
  );
}

/** A plain block of advice: title, lead-in, then short points. */
function TopicText({ topic }: { topic: HelpTopic }) {
  return (
    <div id={topic.id} className={anchor}>
      <h3 className="text-2xl font-bold tracking-[-0.025em]">{topic.title}</h3>
      <p className="mt-3 text-lg leading-8 font-medium">{topic.summary}</p>
      <ul className="mt-4 list-disc space-y-2.5 pl-5 text-base leading-7 text-navy/80 marker:text-sky-ink">
        {topic.points.map((p) => (
          <li key={p}>{p}</li>
        ))}
      </ul>
    </div>
  );
}

/* ------------------------------------------------------------- Customs --- */

function Customs() {
  const { why, classes, declaring, forOthers } = customsTopics;
  return (
    <section
      id="customs"
      aria-labelledby="customs-title"
      className={cn(anchor, "bg-navy-deep py-20 text-white sm:py-28 lg:py-32")}
    >
      <div className={shell}>
        <div id={why.id} className={cn(anchor, "grid gap-8 lg:grid-cols-2 lg:gap-20")}>
          <h2 id="customs-title" className={sectionTitle}>
            {why.title}
          </h2>
          <div className="max-w-xl text-lg leading-8 lg:pt-2">
            <p>{why.summary}</p>
            {why.points.map((p) => (
              <p key={p} className="mt-4 text-white/80">
                {p}
              </p>
            ))}
          </div>
        </div>

        <div id={classes.id} className={cn(anchor, "mt-20 sm:mt-28")}>
          <h3 className="sr-only">{classes.title}</h3>
          <p className="text-lg text-white/85">{classes.summary}</p>
          <dl className="mt-6">
            {classes.points.map((p) => {
              const [name, body] = p.split(": ");
              return (
                <div
                  key={name}
                  className="group/k grid gap-3 border-t border-white/25 py-8 last:border-b lg:grid-cols-2 lg:items-center lg:gap-20"
                >
                  <dt className="font-heading text-[clamp(2.75rem,6.5vw,5.5rem)] leading-none font-extrabold tracking-[-0.05em] text-sky transition-transform duration-500 ease-out group-hover/k:translate-x-3">
                    {name}
                  </dt>
                  <dd className="max-w-xl text-lg leading-8 text-white/85">{body}</dd>
                </div>
              );
            })}
          </dl>
        </div>

        <div className="mt-20 grid gap-14 lg:grid-cols-[5fr_7fr] lg:gap-20">
          <div id={declaring.id} className={anchor}>
            <h3 className="text-2xl font-bold tracking-[-0.025em]">{declaring.title}</h3>
            <p className="mt-3 text-lg leading-8 font-medium">{declaring.summary}</p>
            <ul className="mt-4 list-disc space-y-2.5 pl-5 text-base leading-7 text-white/80 marker:text-sky">
              {declaring.points.map((p) => (
                <li key={p}>{p}</li>
              ))}
            </ul>
          </div>
          <div id={forOthers.id} className={cn(anchor, "bg-[#fbfaf7] p-7 text-navy sm:p-12")}>
            <h3 className="text-3xl leading-none font-extrabold tracking-[-0.04em] sm:text-5xl">
              {forOthers.title}
            </h3>
            <p className="mt-5 text-lg leading-8 font-semibold">{forOthers.summary}</p>
            <ul className="mt-5 space-y-3.5 text-base leading-7">
              {forOthers.points.map((p) => (
                <li key={p} className="flex gap-3.5">
                  <CheckIcon aria-hidden="true" className="mt-1 size-5 shrink-0 text-sky-ink" />
                  {p}
                </li>
              ))}
            </ul>
            <div className="mt-6 flex flex-wrap gap-x-8 gap-y-1">
              <ArrowLink href="/help/carrying-items-for-others">Read the full guide</ArrowLink>
              <ArrowLink href="#customs-authorities">Find official customs rules</ArrowLink>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

/* --------------------------------------------------------- Travel tips --- */

function SmartTravel() {
  return (
    <section
      id="smart-travel"
      aria-labelledby="tips-title"
      className={cn(shell, anchor, "py-20 sm:py-28 lg:py-32")}
    >
      <h2 id="tips-title" className={cn(sectionTitle, "max-w-3xl")}>
        Small habits that save a trip
      </h2>
      <div className="mt-12 sm:mt-16">
        {tips.map((t, i) => (
          <details
            key={t.id}
            id={t.id}
            open={i === 0}
            className={cn(anchor, "group/t border-t border-navy/20 last:border-b")}
          >
            <summary className="flex cursor-pointer list-none items-center gap-6 py-6 sm:py-8 [&::-webkit-details-marker]:hidden">
              <h3 className="flex-1 text-2xl leading-tight font-bold tracking-[-0.03em] transition-colors group-hover/t:text-sky-ink sm:text-4xl">
                {t.title}
              </h3>
              <PlusIcon
                aria-hidden="true"
                className="size-7 shrink-0 text-sky-ink transition-transform duration-300 group-open/t:rotate-45"
              />
            </summary>
            <div className="grid gap-5 pb-10 lg:grid-cols-[5fr_7fr] lg:gap-20">
              <p className="text-lg leading-8 font-medium">{t.summary}</p>
              <ul className="list-disc space-y-2.5 pl-5 text-base leading-7 text-navy/80 marker:text-sky-ink">
                {t.points.map((p) => (
                  <li key={p}>{p}</li>
                ))}
              </ul>
            </div>
          </details>
        ))}
      </div>
    </section>
  );
}

/* ------------------------------------------------ Using PassengerParcel --- */

function UsingPassengerParcel() {
  const { travellers, searchers, details, safety } = guidanceTopics;
  return (
    <section
      id="using-passengerparcel"
      aria-labelledby="using-title"
      className={cn(anchor, "bg-[#e3f1fb] py-20 sm:py-28 lg:py-32")}
    >
      <div className={shell}>
        <div className="grid gap-6 lg:grid-cols-2 lg:gap-20">
          <h2 id="using-title" className={sectionTitle}>
            Sharing space, done sensibly
          </h2>
          <p className="max-w-xl text-lg leading-8 text-navy/85 lg:pt-2">
            {brand.name} is where space is listed and found. What you agree is between the two of
            you: we don’t inspect, carry or deliver anything, or hold any money.
          </p>
        </div>

        <div id={listingTopic.id} className={cn(anchor, "mt-14 bg-white p-7 sm:mt-20 sm:p-12")}>
          <div className="flex flex-col gap-2 lg:flex-row lg:items-baseline lg:justify-between lg:gap-10">
            <h3 className="text-3xl font-extrabold tracking-[-0.035em] sm:text-4xl">
              {listingTopic.title}
            </h3>
            <p className="text-lg text-navy/80">{listingTopic.summary}</p>
          </div>
          <dl className="mt-8">
            {listingTopic.notes.map((n) => (
              <div
                key={n.field}
                className="grid gap-x-10 gap-y-1 border-t border-dashed border-navy/30 py-5 sm:grid-cols-[10rem_1fr] lg:grid-cols-[10rem_17rem_1fr] lg:items-baseline"
              >
                <dt className="text-base text-navy/75">{n.field}</dt>
                <dd className="font-heading text-2xl font-bold tracking-[-0.025em]">{n.value}</dd>
                <dd className="text-base leading-7 text-navy/80 sm:col-start-2 lg:col-start-3">
                  {n.body}
                </dd>
              </div>
            ))}
          </dl>
          <p className="border-t border-dashed border-navy/30 pt-5 text-sm leading-6 text-muted-foreground">
            The details above are made up to show how a listing works.
          </p>
        </div>

        <div className="mt-16 grid gap-x-20 gap-y-14 md:grid-cols-2">
          <TopicText topic={travellers} />
          <TopicText topic={searchers} />
          <TopicText topic={details} />
          <TopicText topic={safety} />
        </div>

        <div className="mt-16 flex flex-col gap-x-8 gap-y-4 sm:flex-row sm:flex-wrap sm:items-center">
          <Link
            href="/explore"
            className="group/cta inline-flex h-14 items-center justify-center gap-3 rounded-full bg-navy px-8 text-base font-semibold text-white transition-colors duration-300 hover:bg-sky hover:text-navy"
          >
            Explore listings
            <ArrowRightIcon
              aria-hidden="true"
              className="size-4 transition-transform duration-300 group-hover/cta:translate-x-1"
            />
          </Link>
          <ArrowLink href="/how-it-works">How it works</ArrowLink>
          <ArrowLink href="/safety">Safety guidelines</ArrowLink>
          <ArrowLink href="/legal/prohibited-items">What must never be listed</ArrowLink>
        </div>
      </div>
    </section>
  );
}

/* -------------------------------------------------------------- Guides --- */

const ARTICLE_ICONS: Record<string, LucideIcon> = {
  "in-an-emergency": PhoneCallIcon,
  "pre-flight-checklist": ClipboardCheckIcon,
  "travel-document-checklist": FileTextIcon,
  "lost-or-delayed-baggage": BriefcaseIcon,
  "airline-and-airport-help": PlaneIcon,
  "travel-safety": ShieldCheckIcon,
  "carrying-items-for-others": PackageCheckIcon,
  "entry-customs-and-travel-advice": ScaleIcon,
  "travel-insurance": ShieldPlusIcon,
};

/** Staff write these in Admin → Travel Help. The emergency guide leads. */
async function Guides() {
  await io();
  const articles = await listPublishedArticles(getDb());
  const lead = articles.find((a) => a.slug === "in-an-emergency");
  const rest = articles.filter((a) => a !== lead);
  return (
    <div className={cn("mt-12 grid gap-10 sm:mt-16 lg:gap-16", lead && "lg:grid-cols-[4fr_8fr]")}>
      {lead && (
        <Link
          href={`/help/${lead.slug}`}
          className="group/g flex flex-col bg-navy p-8 text-white transition-colors duration-300 hover:bg-navy-deep sm:p-10"
        >
          <PhoneCallIcon aria-hidden="true" className="size-9 text-sky" />
          <h3 className="mt-16 text-3xl leading-none font-extrabold tracking-[-0.04em] sm:text-4xl lg:mt-auto">
            {lead.title}
          </h3>
          <p className="mt-4 text-lg leading-8 text-white/85">{lead.summary}</p>
          <span className="mt-6 inline-flex items-center gap-2 text-base font-semibold">
            Read this first
            <ArrowRightIcon
              aria-hidden="true"
              className="size-4 transition-transform duration-300 group-hover/g:translate-x-1"
            />
          </span>
        </Link>
      )}
      <ul className="grid content-start gap-x-12 md:grid-cols-2">
        {rest.map((a) => {
          const Icon = ARTICLE_ICONS[a.slug] ?? BookOpenIcon;
          return (
            <li key={a.id} className="border-t border-navy/20">
              <Link href={`/help/${a.slug}`} className="group/g flex h-full gap-5 py-6">
                <Icon
                  aria-hidden="true"
                  className="mt-0.5 size-6 shrink-0 text-sky-ink"
                  strokeWidth={1.75}
                />
                <span className="flex-1">
                  <span className="block text-xl leading-tight font-bold tracking-[-0.02em] transition-colors group-hover/g:text-sky-ink">
                    {a.title}
                  </span>
                  <span className="mt-1.5 block text-base leading-7 text-navy/80">{a.summary}</span>
                </span>
                <ArrowRightIcon
                  aria-hidden="true"
                  className="mt-1 size-5 shrink-0 text-navy/50 transition duration-300 group-hover/g:translate-x-1 group-hover/g:text-sky-ink"
                />
              </Link>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/* ---------------------------------------------------- Official sources --- */

function OfficialSources() {
  return (
    <section
      id="official-sources"
      aria-labelledby="sources-title"
      className={cn(anchor, "bg-navy-deep py-20 text-white sm:py-28")}
    >
      <div className={shell}>
        <div className="grid gap-6 lg:grid-cols-2 lg:gap-20">
          <h2 id="sources-title" className={sectionTitle}>
            Straight from the source
          </h2>
          <p className="max-w-xl text-lg leading-8 text-white/85 lg:pt-2">
            Rules change, so check them here before you rely on them. In an emergency, call the
            local emergency number. {brand.name} can’t send help.
          </p>
        </div>
        <div className="mt-12 sm:mt-16">
          {officialSources.map((s) => (
            <div
              key={s.id}
              id={s.id}
              className={cn(
                anchor,
                "grid gap-5 border-t border-white/20 py-8 lg:grid-cols-2 lg:gap-20",
              )}
            >
              <div>
                <h3 className="text-2xl font-bold tracking-[-0.025em]">{s.title}</h3>
                <p className="mt-2 max-w-lg text-base leading-7 text-white/80">{s.summary}</p>
              </div>
              <ul className="flex flex-wrap content-start gap-x-8">
                {s.links.map((l) => (
                  <li key={l.url}>
                    <a
                      href={l.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="group/o inline-flex min-h-11 items-center gap-1.5 text-lg font-semibold underline decoration-sky decoration-2 underline-offset-[6px] hover:text-sky"
                    >
                      {l.label}
                      <ArrowUpRightIcon
                        aria-hidden="true"
                        className="size-4 shrink-0 text-sky transition-transform duration-300 group-hover/o:translate-x-0.5 group-hover/o:-translate-y-0.5"
                      />
                      <span className="sr-only"> (opens in a new tab)</span>
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          ))}
          <Suspense fallback={null}>
            <StaffLinks />
          </Suspense>
        </div>
        <div className="grid gap-6 border-t border-white/20 pt-8 text-base leading-7 text-white/80 lg:grid-cols-2 lg:gap-20">
          <p className="max-w-xl">
            We wrote the guidance on this page as general help. The links go to official government
            and industry websites, last checked on {LINKS_CHECKED}. Found something out of date?{" "}
            <Link
              href="/contact?topic=travel_help"
              className="font-semibold text-white underline decoration-sky decoration-2 underline-offset-4 hover:text-sky"
            >
              Tell us
            </Link>
            .
          </p>
          <div className="[&_p]:text-sm [&_p]:text-white/80">
            <OfflineReady label="the Help Centre" />
          </div>
        </div>
      </div>
    </section>
  );
}

/** Worldwide links staff have reviewed and published, if any aren't listed above. */
async function StaffLinks() {
  await io();
  const listed = new Set(officialSources.flatMap((s) => s.links.map((l) => l.url)));
  const links = (await listWorldwideLinks(getDb())).filter((l) => !listed.has(l.url));
  if (!links.length) return null;
  return (
    <div className="border-t border-white/20 py-8">
      <h3 className="mb-5 text-2xl font-bold tracking-[-0.025em]">More official services</h3>
      <HelpLinkList links={links} now={new Date()} />
    </div>
  );
}

/* --------------------------------------------------------------- Links --- */

function ArrowLink({
  href,
  className,
  children,
}: {
  href: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <Link
      href={href}
      className={cn(
        "group/link inline-flex min-h-11 w-fit items-center gap-2 text-base font-semibold text-navy underline decoration-sky decoration-2 underline-offset-[6px]",
        className,
      )}
    >
      {children}
      <ArrowRightIcon
        aria-hidden="true"
        className="size-4 transition-transform duration-300 group-hover/link:translate-x-1"
      />
    </Link>
  );
}
