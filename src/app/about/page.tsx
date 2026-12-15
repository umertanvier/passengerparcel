import type { Metadata } from "next";
import type { ReactNode } from "react";
import Image from "next/image";
import Link from "next/link";
import { ArrowDownIcon, ArrowRightIcon, PlaneIcon } from "lucide-react";
import { Suitcase } from "@/components/about/suitcase";
import { MemberLink } from "@/components/auth/member-link";
import { brand } from "@/config/brand.config";
import { photos } from "@/config/media";
import { pageMetadata } from "@/lib/seo";
import { cn } from "@/lib/utils";

export const metadata: Metadata = pageMetadata({
  title: `About ${brand.name}, the marketplace for unused luggage space`,
  description: `Why ${brand.name} exists, who it’s for, and how travellers with spare luggage space meet people looking for it. Not an airline, not a courier: a place to list and search.`,
  path: "/about",
  branded: true,
});

/** Scroll motion lives in globals.css (`about-*`). Without it, everything is simply in place. */
export default function AboutPage() {
  return (
    <div data-smooth-anchors className="bg-[#fbfaf7] text-navy">
      <Hero />
      <Idea />
      <Marketplace />
      <Principles />
      <Role />
      <Places />
      <Closing />
    </div>
  );
}

const shell = "mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8";
const headline =
  "font-extrabold tracking-[-0.045em] text-balance text-[2.75rem]/[0.98] sm:text-6xl/[0.98] lg:text-7xl/[0.98]";

function Hero() {
  return (
    <section className="relative isolate flex min-h-[calc(100svh-4rem)] flex-col justify-end overflow-clip bg-navy-deep text-white lg:min-h-[max(40rem,calc(100svh-4rem))]">
      <div aria-hidden="true" className="about-hero-photo absolute inset-0 -z-10">
        <Image
          src={photos.cabinWindows.src}
          alt=""
          fill
          preload
          fetchPriority="high"
          sizes="100vw"
          className="object-cover object-[32%_30%] sm:object-[50%_35%]"
        />
        <div className="absolute inset-0 bg-[linear-gradient(to_top,var(--navy-deep)_4%,rgba(7,20,40,0.78)_38%,rgba(7,20,40,0.05)_78%)]" />
      </div>

      <div className={cn(shell, "pt-72 pb-10 sm:pb-14 lg:pt-48")}>
        <h1 className="about-hero-title text-[clamp(3.5rem,11.4vw,9.75rem)] leading-[0.88] font-extrabold tracking-[-0.055em]">
          Travel has <span className="block">space for more.</span>
        </h1>
        <div className="mt-8 flex flex-col gap-8 lg:mt-10 xl:flex-row xl:items-end xl:justify-between">
          <p className="max-w-lg text-lg leading-8 text-white/85 sm:text-xl sm:leading-9">
            {brand.name} is a global marketplace for unused luggage space. Travellers list what they
            won’t use, and people who need space on that route find them.
          </p>
          <Actions />
        </div>
        <a
          href="#idea"
          className="group/down mt-12 hidden min-h-11 items-center gap-3 text-base font-medium text-white/85 transition-colors hover:text-white lg:inline-flex"
        >
          <ArrowDownIcon
            aria-hidden="true"
            className="size-5 text-sky transition-transform duration-300 group-hover/down:translate-y-1"
          />
          See the idea
        </a>
      </div>
    </section>
  );
}

function Idea() {
  return (
    <section
      id="idea"
      aria-labelledby="idea-title"
      className={cn(shell, "scroll-mt-16 py-24 sm:py-32 lg:py-44")}
    >
      <div className="grid gap-16 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)] lg:gap-20">
        <div className="lg:pt-10">
          <h2 id="idea-title" className={headline}>
            A journey has a route, a date and, sometimes, room to spare.
          </h2>
          <div className="mt-10 max-w-xl space-y-6 text-lg leading-8 text-navy/80 sm:mt-14 sm:text-xl sm:leading-9 lg:ml-auto">
            <p>
              Someone else may be looking for space on that very route. Usually, the two never hear
              about each other.
            </p>
            <p>
              That is the gap we’re building for: one clear place for travellers to say what they
              have, and a fast way for everyone else to find it.
            </p>
            <p className="font-semibold text-navy">
              Try it. Pack the suitcase and see what’s left.
            </p>
          </div>
        </div>
        <Suitcase />
      </div>
    </section>
  );
}

function Marketplace() {
  return (
    <section
      aria-labelledby="marketplace-title"
      className="relative isolate overflow-clip bg-navy-deep py-24 text-white sm:py-32 lg:py-40"
    >
      <div
        aria-hidden="true"
        className="absolute inset-0 -z-20 bg-[radial-gradient(60rem_40rem_at_50%_45%,rgba(56,163,224,0.2),transparent_70%)]"
      />
      <div className={shell}>
        <h2
          id="marketplace-title"
          className="text-[clamp(3rem,9.5vw,8.25rem)] leading-[0.9] font-extrabold tracking-[-0.055em]"
        >
          Two people. <span className="block text-sky sm:text-right">One route.</span>
        </h2>

        <div className="relative mt-16 grid grid-cols-[minmax(0,1fr)] gap-16 sm:mt-24 lg:grid-cols-[minmax(0,4fr)_minmax(0,4fr)_minmax(0,4fr)] lg:gap-10">
          <RouteLine />

          <Side photo={photos.travellerAtDusk} title="The traveller" className="max-sm:max-w-sm">
            Is already making the trip. Publishes the route, the dates, the space in kilograms and a
            price per kg, then chooses how people can get in touch.
          </Side>

          <div className="lg:pt-56">
            <ExampleListing />
            <p className="mx-auto mt-8 max-w-sm text-center text-lg leading-8 text-white/85">
              The listing is where they meet. Publishing it and finding it is what {brand.name} is
              for.
            </p>
          </div>

          <Side
            photo={photos.windowSkyline}
            title="The person looking for space"
            className="max-sm:max-w-sm sm:max-lg:flex-row-reverse lg:pt-28"
          >
            Searches by route and date, compares space and price, and contacts the traveller
            directly. Nothing yet? Saves the search and gets an email when something matches.
          </Side>
        </div>

        <div className="mt-24 grid gap-8 border-t border-white/20 pt-12 sm:mt-32 lg:grid-cols-2 lg:gap-20">
          <p className="font-heading text-4xl leading-[1.05] font-bold tracking-[-0.035em] text-balance sm:text-5xl">
            Everything after hello is between them.
          </p>
          <div className="max-w-xl text-lg leading-8 text-white/80">
            <p>
              Users agree their own arrangements, directly. We don’t take part in them, handle
              anything that’s carried or hold any money between the two.
            </p>
            <TextLink href="/how-it-works" className="mt-6 text-white">
              Discover how it works
            </TextLink>
          </div>
        </div>
      </div>
    </section>
  );
}

function Side({
  photo,
  title,
  className,
  children,
}: {
  photo: { src: string; alt: string };
  title: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <div className={cn("sm:max-lg:flex sm:max-lg:items-center sm:max-lg:gap-10", className)}>
      <div className="relative aspect-[4/5] overflow-clip bg-navy sm:max-lg:w-1/2 sm:max-lg:shrink-0">
        <Image
          src={photo.src}
          alt={photo.alt}
          fill
          sizes="(min-width: 1024px) 30vw, 24rem"
          className="object-cover object-top"
        />
      </div>
      <div>
        <h3 className="mt-6 text-2xl font-bold">{title}</h3>
        <p className="mt-3 text-lg leading-8 text-white/80">{children}</p>
      </div>
    </div>
  );
}

/** Joins the two photographs across the gap above the listing; drawn as the section scrolls in. */
function RouteLine() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 1200 400"
      fill="none"
      className="absolute inset-x-0 top-0 -z-10 hidden w-full lg:block"
    >
      <path
        d="M360 100C500 10 540 190 650 150S780 50 880 190"
        pathLength="1"
        stroke="var(--sky)"
        strokeWidth="4"
        strokeDasharray="1"
        className="about-route"
      />
    </svg>
  );
}

/** A made-up listing, labelled as an example, set like a boarding pass. */
function ExampleListing() {
  return (
    <div className="about-rise mx-auto max-w-sm bg-[#fbfaf7] text-navy shadow-[0_40px_80px_-30px_rgba(0,0,0,0.7)] [mask:radial-gradient(0.7rem_at_0_calc(100%-6.25rem),transparent_98%,#000)_left/51%_100%_no-repeat,radial-gradient(0.7rem_at_100%_calc(100%-6.25rem),transparent_98%,#000)_right/51%_100%_no-repeat]">
      <div className="p-7">
        <p className="text-sm text-muted-foreground">An example of a listing</p>
        <p className="mt-5 flex items-center justify-between gap-3 font-heading text-2xl font-extrabold tracking-[-0.03em] sm:text-3xl lg:text-2xl xl:text-3xl">
          Karachi
          <PlaneIcon aria-label="to" className="size-6 shrink-0 rotate-45 text-sky-ink" />
          Toronto
        </p>
        <p className="mt-5 text-base text-navy/80">Departs 14 March, contact by website message</p>
      </div>
      <dl className="flex h-25 items-center justify-between border-t border-dashed border-navy/30 px-7">
        <div>
          <dt className="text-sm text-muted-foreground">Space</dt>
          <dd className="font-heading text-2xl font-bold">8 kg</dd>
        </div>
        <div className="text-right">
          <dt className="text-sm text-muted-foreground">Price per kg</dt>
          <dd className="font-heading text-2xl font-bold">US$12</dd>
        </div>
      </dl>
    </div>
  );
}

const principles = [
  {
    title: "Simple to publish",
    body: "Posting a journey shouldn’t take a long sign-up process. Say where, when and how much space, and you’re nearly done.",
  },
  {
    title: "Private by default",
    body: "Contact details are shown only when a traveller explicitly chooses to share them, method by method.",
  },
  {
    title: "Honest about what’s here",
    body: "No fake listings, no fake reviews, no inflated numbers and no verification badges we haven’t earned.",
  },
  {
    title: "Clear about the cost",
    body: "Searching is free. When a listing fee applies, the traveller sees the full calculation before paying it.",
  },
];

function Principles() {
  return (
    <section
      aria-labelledby="principles-title"
      className={cn(shell, "py-24 sm:py-32 lg:grid lg:grid-cols-[4fr_8fr] lg:gap-16 lg:py-44")}
    >
      <div>
        <h2
          id="principles-title"
          className="max-w-xs text-2xl leading-tight font-bold text-sky-ink lg:sticky lg:top-32 lg:text-3xl"
        >
          What we hold ourselves to
        </h2>
      </div>
      <ul className="mt-10 lg:mt-0">
        {principles.map((p) => (
          <li
            key={p.title}
            className="group/p border-t border-navy/20 py-10 last:border-b sm:py-14"
          >
            <h3 className="text-4xl leading-none font-extrabold tracking-[-0.045em] transition-transform duration-500 ease-out group-hover/p:translate-x-3 sm:text-6xl">
              {p.title}
            </h3>
            <p className="mt-5 max-w-xl text-lg leading-8 text-navy/80 sm:ml-auto">{p.body}</p>
          </li>
        ))}
      </ul>
    </section>
  );
}

const notUs = ["Airline", "Courier", "Freight forwarder", "Customs broker", "Travel agent"];

function Role() {
  return (
    <section aria-labelledby="role-title" className="overflow-clip">
      <div className="about-open relative h-[60svh] min-h-96 overflow-clip bg-navy sm:h-[85svh]">
        <Image
          src={photos.terminalWalk.src}
          alt={photos.terminalWalk.alt}
          fill
          sizes="100vw"
          className="about-drift object-cover"
        />
      </div>

      <div className={cn(shell, "py-24 sm:py-32 lg:py-40")}>
        <h2 id="role-title" className="text-2xl font-bold text-sky-ink lg:text-3xl">
          What we are not
        </h2>
        <ul className="mt-8 font-heading text-[clamp(2.1rem,10.5vw,7.5rem)] leading-[1.02] font-extrabold tracking-[-0.055em] whitespace-nowrap">
          {notUs.map((item) => (
            <li key={item}>
              <span className="relative inline-block text-navy/60">
                {item}
                <span
                  aria-hidden="true"
                  className="about-strike absolute inset-x-[-0.06em] top-[54%] h-[0.07em] origin-left bg-sky"
                />
              </span>
            </li>
          ))}
        </ul>
        <div className="mt-16 grid gap-8 sm:mt-24 lg:grid-cols-2 lg:gap-20">
          <p className="font-heading text-4xl leading-[1.05] font-bold tracking-[-0.035em] text-balance sm:text-5xl">
            We’re the place where the space is listed and found.
          </p>
          <div className="max-w-xl text-lg leading-8 text-navy/80">
            <p>
              {brand.name} is technology for publishing, searching and discovering listings. We
              don’t receive, inspect, store, carry or deliver anyone’s goods or baggage.
            </p>
            <p className="mt-5">
              Users are responsible for following the law, customs rules and their airline’s rules.
            </p>
            <div className="mt-6 flex flex-wrap gap-x-8 gap-y-2">
              <TextLink href="/safety">Read our safety guidelines</TextLink>
              <TextLink href="/legal/terms">See our terms</TextLink>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

function Places() {
  return (
    <section
      aria-labelledby="places-title"
      className="grid bg-[#100b08] text-white lg:min-h-[85svh] lg:grid-cols-[7fr_5fr]"
    >
      <div className="relative min-h-[26rem] overflow-clip lg:order-last lg:col-start-1 lg:row-start-1">
        <Image
          src={photos.cityFromAbove.src}
          alt={photos.cityFromAbove.alt}
          fill
          sizes="(min-width: 1024px) 60vw, 100vw"
          className="about-drift object-cover"
        />
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-[linear-gradient(to_top,#100b08,transparent_35%)] lg:bg-[linear-gradient(to_left,#100b08,transparent_45%)]"
        />
      </div>
      <div className="flex flex-col justify-center px-4 pt-4 pb-24 sm:px-6 lg:col-start-2 lg:row-start-1 lg:py-24 lg:pr-12 lg:pl-4">
        <h2 id="places-title" className={cn(headline, "lg:text-6xl/[0.98] xl:text-7xl/[0.98]")}>
          Made for the world. One route at a time.
        </h2>
        <p className="mt-8 max-w-lg text-lg leading-8 text-white/85">
          {brand.name} is built for travellers everywhere. Most countries are open for listings, and
          a few are not. Airline and customs rules differ on every route, so check them before you
          agree to anything.
        </p>
        <TextLink href="/explore" className="mt-6 text-white">
          Search luggage space by route
        </TextLink>
      </div>
    </section>
  );
}

function Closing() {
  return (
    <section
      aria-labelledby="closing-title"
      className="relative isolate flex min-h-[90svh] flex-col justify-end overflow-clip bg-navy-deep text-white"
    >
      <div aria-hidden="true" className="absolute inset-0 -z-10 overflow-clip">
        <Image
          src={photos.duskWing.src}
          alt=""
          fill
          sizes="100vw"
          className="about-drift object-cover object-[60%_50%]"
        />
        <div className="absolute inset-0 bg-[linear-gradient(to_top,var(--navy-deep)_2%,rgba(7,20,40,0.72)_45%,rgba(7,20,40,0.15)_85%)]" />
      </div>
      <div className={cn(shell, "pt-48 pb-20 sm:pb-28")}>
        <h2
          id="closing-title"
          className="max-w-5xl text-[clamp(3rem,9vw,8rem)] leading-[0.92] font-extrabold tracking-[-0.055em] text-balance"
        >
          Where are you heading next?
        </h2>
        <div className="mt-10 flex flex-col gap-8 lg:flex-row lg:items-end lg:justify-between">
          <Actions />
          <p className="text-lg text-white/85">
            Questions or feedback?{" "}
            <Link
              href="/contact"
              className="font-semibold text-white underline decoration-sky decoration-2 underline-offset-4 hover:text-sky"
            >
              Talk to us
            </Link>
          </p>
        </div>
      </div>
    </section>
  );
}

/** The two main ways in. Members go straight to the listing form; visitors sign up first. */
function Actions() {
  return (
    <div className="flex flex-col gap-3 sm:flex-row">
      <Link
        href="/explore"
        className="group/cta inline-flex h-14 shrink-0 items-center justify-center gap-3 rounded-full bg-white px-8 text-base font-semibold whitespace-nowrap text-navy transition-colors duration-300 hover:bg-sky"
      >
        Explore listings
        <ArrowRightIcon
          aria-hidden="true"
          className="size-4 transition-transform duration-300 group-hover/cta:translate-x-1"
        />
      </Link>
      <MemberLink
        href="/register"
        memberHref="/dashboard/listings/new"
        className="inline-flex h-14 shrink-0 items-center justify-center rounded-full border border-white/60 bg-navy-deep/30 px-8 text-base font-semibold whitespace-nowrap text-white transition-colors duration-300 hover:border-white hover:bg-white hover:text-navy"
      >
        List your spare space
      </MemberLink>
    </div>
  );
}

function TextLink({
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
        "group/link inline-flex min-h-11 w-fit items-center gap-2 text-lg font-semibold text-navy underline decoration-sky decoration-2 underline-offset-[6px]",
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
