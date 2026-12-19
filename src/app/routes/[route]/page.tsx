import type { Metadata } from "next";
import { cache, Suspense, type CSSProperties, type ReactNode } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { io } from "next/cache";
import {
  ArrowRightIcon,
  BellRingIcon,
  CalendarClockIcon,
  ExternalLinkIcon,
  FileCheck2Icon,
  HandshakeIcon,
  LuggageIcon,
  PackageIcon,
  PackagePlusIcon,
  PhoneCallIcon,
  ShieldBanIcon,
} from "lucide-react";
import { SaveSearch } from "@/components/alerts/save-search";
import { MemberLink } from "@/components/auth/member-link";
import { ListingCard } from "@/components/listings/listing-card";
import { ParcelCard } from "@/components/parcels/parcel-card";
import { RouteArc } from "@/components/routes/route-arc";
import { RouteTicket } from "@/components/routes/route-ticket";
import { buttonVariants } from "@/components/ui/button";
import { brand } from "@/config/brand.config";
import { ARRIVAL_CUSTOMS } from "@/content/routes";
import { getDb } from "@/db";
import { env } from "@/env";
import { formatDate, formatKg } from "@/lib/format";
import { formatMoney } from "@/lib/listing-rules";
import { priceRanges } from "@/lib/routes";
import { countryInText, pageMetadata } from "@/lib/seo";
import { cn } from "@/lib/utils";
import { getSaveStates } from "@/server/listings/save-state";
import { searchParcelRequests } from "@/server/parcels/search";
import { parcelsHref } from "@/lib/parcel-search-params";
import { getRoute, listRoutes } from "@/server/routes/service";

const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000";
const includeDemo = env.APP_ENV !== "production";
const load = cache((slug: string) => getRoute(getDb(), slug, { includeDemo }));

export async function generateMetadata(props: PageProps<"/routes/[route]">): Promise<Metadata> {
  const { route: slug } = await props.params;
  await io(); // listings go live and end over time
  const route = await load(slug);
  if (!route) return { title: "Route not found", robots: { index: false } };
  const { from, to } = route;
  return {
    ...pageMetadata({
      title: `${from.name} to ${to.name}: spare luggage space from travellers`,
      description: `Find travellers flying from ${countryInText(from.name)} to ${countryInText(to.name)} with spare checked baggage. Compare dates, kilograms and price per kg, contact them directly, and check the customs rules first.`,
      path: route.path,
    }),
    robots: route.visibility === "index" ? undefined : { index: false, follow: true },
  };
}

export default function RoutePage(props: PageProps<"/routes/[route]">) {
  return (
    <Suspense fallback={<div className="min-h-[70vh] bg-navy-deep" aria-busy="true" />}>
      <Route params={props.params} />
    </Suspense>
  );
}

async function Route({ params }: { params: PageProps<"/routes/[route]">["params"] }) {
  const { route: slug } = await params;
  await io();
  const route = await load(slug);
  if (!route) notFound();

  const { from, to, listings, launch } = route;
  const now = new Date();
  const [saveState, others, parcels] = await Promise.all([
    getSaveStates(listings, `${route.path}#trips`),
    listRoutes(getDb(), { includeDemo, now }),
    searchParcelRequests(
      getDb(),
      { from: from.name, to: to.name, sort: "needed_soonest", page: 1 },
      { now, includeDemo },
    ),
  ]);
  const requests = parcels.requests.slice(0, 3);
  const requestSave = await getSaveStates(requests, `${route.path}#requests`);
  const requestsHref = parcelsHref({
    from: from.name,
    to: to.name,
    sort: "needed_soonest",
    page: 1,
  });
  const related = [
    ...others.filter((r) => r.from.code === to.code && r.to.code === from.code),
    ...others.filter(
      (r) =>
        r.path !== route.path &&
        !(r.from.code === to.code && r.to.code === from.code) &&
        (r.to.code === to.code || r.from.code === from.code),
    ),
  ].slice(0, 3);

  const live = listings.length;
  const totalKg = listings.reduce((sum, l) => sum + l.capacityKg, 0);
  const prices = priceRanges(listings);
  const cities = [
    ...new Map(listings.map((l) => [`${l.originCity}>${l.destinationCity}`, l] as const)).values(),
  ];
  const fromIn = countryInText(from.name);
  const toIn = countryInText(to.name);
  const breadcrumbs = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { name: "Home", path: "/" },
      { name: "Routes", path: "/routes" },
      { name: `${from.name} to ${to.name}`, path: route.path },
    ].map((b, i) => ({
      "@type": "ListItem",
      position: i + 1,
      name: b.name,
      item: new URL(b.path, siteUrl).toString(),
    })),
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(breadcrumbs).replace(/</g, "\\u003c"),
        }}
      />

      {/* Hero: the route itself */}
      <section className="relative isolate overflow-hidden bg-navy-deep text-white">
        <div
          aria-hidden="true"
          className="absolute inset-0 -z-10 bg-[radial-gradient(ellipse_at_top_right,rgba(56,163,224,0.32),transparent_55%),radial-gradient(ellipse_at_bottom_left,rgba(56,163,224,0.14),transparent_50%)]"
        />
        <div
          aria-hidden="true"
          className="absolute inset-0 -z-10 bg-[radial-gradient(rgba(255,255,255,0.09)_1px,transparent_1px)] [mask-image:linear-gradient(to_bottom,black,transparent_85%)] [background-size:22px_22px]"
        />
        <div className="mx-auto grid max-w-7xl items-center gap-10 px-4 pt-10 pb-14 sm:px-6 sm:pt-14 sm:pb-20 lg:grid-cols-[1.05fr_1fr] lg:px-8">
          <div>
            <nav aria-label="Breadcrumb" className="text-sm text-white/60">
              <ol className="flex flex-wrap items-center gap-1.5">
                <li>
                  <Link href="/" className="hover:text-white">
                    Home
                  </Link>
                </li>
                <li aria-hidden="true">/</li>
                <li>
                  <Link href="/routes" className="hover:text-white">
                    Routes
                  </Link>
                </li>
                <li aria-hidden="true">/</li>
                <li aria-current="page" className="text-white/85">
                  {from.name} to {to.name}
                </li>
              </ol>
            </nav>
            <p className="mt-6 inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/5 px-3 py-1 text-sm text-white/85 backdrop-blur">
              {live > 0 ? (
                <>
                  <span className="relative flex size-2">
                    <span className="absolute inline-flex size-full animate-ping rounded-full bg-emerald-400/70 motion-reduce:animate-none" />
                    <span className="relative inline-flex size-2 rounded-full bg-emerald-400" />
                  </span>
                  {live} live {live === 1 ? "listing" : "listings"} on this route
                </>
              ) : (
                <>
                  <LuggageIcon className="size-4 text-sky" aria-hidden="true" />
                  Route guide
                </>
              )}
            </p>
            <h1 className="mt-5 text-4xl leading-[1.04] font-extrabold sm:text-6xl">
              {from.name} to {to.name}
              <span className="mt-2 block text-2xl font-bold text-sky sm:text-3xl">
                Spare luggage space from travellers
              </span>
            </h1>
            <p className="mt-6 max-w-xl text-lg leading-8 text-white/75">
              {launch?.intro ??
                `Travellers flying from ${fromIn} to ${toIn} list the checked baggage they won’t use. Compare dates, kilograms and price per kg, then contact them directly.`}
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <a
                href="#trips"
                className={cn(
                  buttonVariants({ size: "lg" }),
                  "h-12 bg-sky px-6 text-navy-deep hover:bg-sky/90",
                )}
              >
                {live > 0 ? "See upcoming trips" : "Get trip alerts"}
                <ArrowRightIcon data-icon="inline-end" />
              </a>
              <MemberLink
                href="/register"
                memberHref="/dashboard/listings/new"
                className={cn(
                  buttonVariants({ variant: "outline", size: "lg" }),
                  "h-12 border-white/25 bg-white/5 px-6 text-white hover:bg-white/10 hover:text-white",
                )}
              >
                List your spare space
              </MemberLink>
            </div>
          </div>

          <div className="rounded-[2rem] border border-white/10 bg-white/[0.04] p-5 shadow-2xl shadow-black/20 backdrop-blur-sm sm:p-7">
            <RouteArc from={from} to={to} />
            <dl className="mt-7 grid grid-cols-2 gap-3 border-t border-white/10 pt-6">
              <Stat label="Live listings">
                <span className="sr-only">{live}</span>
                <span
                  aria-hidden="true"
                  className="route-count"
                  style={{ "--route-to": live } as CSSProperties}
                />
              </Stat>
              <Stat label="Space listed">{live > 0 ? formatKg(totalKg) : "—"}</Stat>
              <Stat label="Price per kg">
                {prices.length === 0
                  ? "—"
                  : prices.map((p) => (
                      <span key={p.currencyCode} className="block">
                        {formatMoney(p.min, p.currencyCode, p.minorUnits)}
                        {p.max !== p.min && (
                          <>–{formatMoney(p.max, p.currencyCode, p.minorUnits)}</>
                        )}
                      </span>
                    ))}
              </Stat>
              <Stat label="Next departure">
                {listings[0] ? formatDate(listings[0].departureDate) : "—"}
              </Stat>
            </dl>
          </div>
        </div>
      </section>

      {/* Trips */}
      <section id="trips" className="scroll-mt-20 bg-white">
        <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6 sm:py-20 lg:px-8">
          <div className="flex flex-col justify-between gap-6 sm:flex-row sm:items-end">
            <div className="max-w-2xl">
              <p className="mb-3 text-sm font-semibold tracking-wide text-sky-ink uppercase">
                Upcoming trips
              </p>
              <h2 className="text-3xl font-bold text-navy sm:text-4xl">
                {live > 0
                  ? `Travellers flying from ${fromIn} to ${toIn}`
                  : `No trips listed from ${fromIn} to ${toIn} yet`}
              </h2>
              <p className="mt-4 text-lg leading-8 text-muted-foreground">
                {live > 0
                  ? "Soonest departure first. Each price is per kilogram, in the traveller’s own currency."
                  : "New listings appear here the moment a traveller publishes one. Get an email when that happens, or be the first to list."}
              </p>
            </div>
            {live > 0 && (
              <Link
                href={`/explore?${new URLSearchParams({ from: from.name, to: to.name })}`}
                className={cn(buttonVariants({ variant: "outline", size: "lg" }), "h-11 px-5")}
              >
                Filter by date and price <ArrowRightIcon data-icon="inline-end" />
              </Link>
            )}
          </div>

          {live > 0 && (
            <>
              <ul className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
                {listings.map((l) => (
                  <li key={l.id} className="route-reveal">
                    <ListingCard listing={l} now={now} save={saveState(l.id)} />
                  </li>
                ))}
              </ul>
              {cities.length > 0 && (
                <div className="mt-10 flex flex-wrap items-center gap-2">
                  <p className="mr-1 text-sm text-muted-foreground">Cities on this route:</p>
                  {cities.map((c) => (
                    <Link
                      key={`${c.originCity}>${c.destinationCity}`}
                      href={`/explore?${new URLSearchParams({ from: c.originCity, to: c.destinationCity })}`}
                      className="inline-flex items-center gap-1.5 rounded-full border bg-white px-3.5 py-1.5 text-sm font-medium text-navy transition-colors hover:border-sky hover:bg-sky-mist"
                    >
                      {c.originCity}
                      <ArrowRightIcon className="size-3.5 text-sky-ink" aria-hidden="true" />
                      <span className="sr-only">to</span>
                      {c.destinationCity}
                    </Link>
                  ))}
                </div>
              )}
            </>
          )}

          {/* Two ways in: wait for a trip, or offer one */}
          <div className="mt-12 grid gap-5 lg:grid-cols-2">
            <div className="route-reveal relative overflow-hidden rounded-3xl border border-sky/25 bg-linear-to-br from-sky-mist via-white to-white p-7 sm:p-9">
              <BellRingIcon className="size-7 text-sky-ink" aria-hidden="true" />
              <h3 className="mt-4 text-2xl font-bold text-navy">
                {live > 0 ? "Get the next trips by email" : "Be first to hear about a trip"}
              </h3>
              <p className="mt-2 max-w-md leading-7 text-muted-foreground">
                Save this route and we’ll email you when a traveller lists space from {fromIn} to{" "}
                {toIn}. Turn it off whenever you like.
              </p>
              <div className="mt-6">
                <SaveSearch
                  filters={{ from: from.name, to: to.name }}
                  defaultName={`${from.name} → ${to.name}`}
                  prominent
                />
              </div>
            </div>
            <div className="route-reveal relative overflow-hidden rounded-3xl bg-navy p-7 text-white sm:p-9">
              <div
                aria-hidden="true"
                className="absolute -top-16 -right-16 size-56 rounded-full bg-sky/25 blur-3xl"
              />
              <LuggageIcon className="relative size-7 text-sky" aria-hidden="true" />
              <h3 className="relative mt-4 text-2xl font-bold">Flying this route soon?</h3>
              <p className="relative mt-2 max-w-md leading-7 text-white/75">
                List the checked baggage you won’t use. You choose the price per kg, who you talk to
                and what you agree to carry.
              </p>
              <MemberLink
                href="/register"
                memberHref="/dashboard/listings/new"
                className={cn(
                  buttonVariants({ size: "lg" }),
                  "relative mt-6 h-11 bg-sky px-5 text-navy-deep hover:bg-sky/90",
                )}
              >
                List your spare space <ArrowRightIcon data-icon="inline-end" />
              </MemberLink>
            </div>
          </div>

          {/* The other side of the marketplace: things people need carried on this route */}
          <section id="requests" aria-labelledby="requests-title" className="mt-16 scroll-mt-24">
            <div className="flex flex-col justify-between gap-6 sm:flex-row sm:items-end">
              <div className="max-w-2xl">
                <p className="flex items-center gap-2 text-sm font-semibold tracking-[0.14em] text-amber-800 uppercase">
                  <PackageIcon className="size-4" aria-hidden="true" /> Parcel requests
                </p>
                <h2 id="requests-title" className="mt-2 text-3xl font-bold text-navy">
                  {parcels.total > 0
                    ? `Things people need carried from ${fromIn} to ${toIn}`
                    : `Need something taken from ${fromIn} to ${toIn}?`}
                </h2>
                <p className="mt-3 leading-7 text-muted-foreground">
                  {parcels.total > 0
                    ? "Travelling this way? These senders are looking for someone on this route. Each request lists what it is, its weight and when it’s needed."
                    : "Post a free parcel request. Travellers flying this route can find it and get in touch with you directly."}
                </p>
              </div>
              <div className="flex flex-wrap gap-3">
                {parcels.total > 0 && (
                  <Link
                    href={requestsHref}
                    className={cn(buttonVariants({ variant: "outline", size: "lg" }), "h-11 px-5")}
                  >
                    {parcels.total > requests.length
                      ? `See all ${parcels.total} requests`
                      : "Browse requests"}{" "}
                    <ArrowRightIcon data-icon="inline-end" />
                  </Link>
                )}
                <Link
                  href="/dashboard/parcels/new"
                  className={cn(buttonVariants({ size: "lg" }), "h-11 gap-2 px-5")}
                >
                  <PackagePlusIcon aria-hidden="true" /> Post a parcel request
                </Link>
              </div>
            </div>
            <div className="mt-6">
              <SaveSearch
                kind="request"
                filters={{ from: from.name, to: to.name }}
                defaultName={`Requests: ${from.name} → ${to.name}`}
              />
            </div>
            {requests.length > 0 && (
              <ul className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
                {requests.map((r) => (
                  <li key={r.id} className="route-reveal">
                    <ParcelCard request={r} now={now} save={requestSave(r.id)} />
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </section>

      {/* Before you travel */}
      <section className="bg-muted">
        <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6 sm:py-20 lg:px-8">
          <div className="max-w-2xl">
            <p className="mb-3 text-sm font-semibold tracking-wide text-sky-ink uppercase">
              Before you hand anything over
            </p>
            <h2 className="text-3xl font-bold text-navy sm:text-4xl">Check the rules for {toIn}</h2>
            <p className="mt-4 text-lg leading-8 text-muted-foreground">
              The traveller is responsible for everything in their bags at the border. Agree what
              will be carried, see it packed, and check the official rules first.
            </p>
          </div>
          <ul
            className={cn(
              "mt-10 grid gap-4 sm:grid-cols-2",
              ARRIVAL_CUSTOMS[to.code] ? "lg:grid-cols-3" : "lg:grid-cols-4",
            )}
          >
            {ARRIVAL_CUSTOMS[to.code] && (
              <Guide
                href={ARRIVAL_CUSTOMS[to.code].href}
                icon={FileCheck2Icon}
                title={ARRIVAL_CUSTOMS[to.code].label}
                text={ARRIVAL_CUSTOMS[to.code].note}
                external
                featured
              />
            )}
            <Guide
              href="/help/carrying-items-for-others"
              icon={HandshakeIcon}
              title="Carrying items for someone else"
              text="What to agree, what to check and when to say no."
            />
            <Guide
              href="/legal/prohibited-items"
              icon={ShieldBanIcon}
              title="Prohibited items"
              text="What can never be listed, offered or carried through the site."
            />
            <Guide
              href="/help/pre-flight-checklist"
              icon={CalendarClockIcon}
              title="Pre-flight checklist"
              text="Documents, baggage and timings to sort before you leave."
            />
            <Guide
              href={`/help/countries/${to.code.toLowerCase()}`}
              icon={PhoneCallIcon}
              title={`Emergency numbers in ${toIn}`}
              text="Checked against official sources, and saved for offline use."
            />
          </ul>
          <p className="mt-10 max-w-3xl text-sm leading-6 text-muted-foreground">
            {brand.name} is a listing and discovery service. It is not an airline, courier or
            freight forwarder, and it doesn’t handle, carry or deliver anything. Arrangements are
            between travellers and the people they agree to help.
          </p>
        </div>
      </section>

      {related.length > 0 && (
        <section className="bg-white">
          <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6 sm:py-20 lg:px-8">
            <div className="flex flex-col justify-between gap-6 sm:flex-row sm:items-end">
              <h2 className="text-3xl font-bold text-navy">Related routes</h2>
              <Link
                href="/routes"
                className="inline-flex items-center gap-1.5 font-medium text-sky-ink hover:underline"
              >
                All routes <ArrowRightIcon className="size-4" aria-hidden="true" />
              </Link>
            </div>
            <ul className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {related.map((r) => (
                <li key={r.path} className="route-reveal">
                  <RouteTicket route={r} />
                </li>
              ))}
            </ul>
          </div>
        </section>
      )}
    </>
  );
}

function Stat({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="rounded-2xl bg-white/[0.06] px-4 py-3">
      <dt className="text-xs text-white/60">{label}</dt>
      <dd className="mt-1 text-lg font-bold text-white tabular-nums">{children}</dd>
    </div>
  );
}

function Guide({
  href,
  icon: Icon,
  title,
  text,
  external = false,
  featured = false,
}: {
  href: string;
  icon: typeof FileCheck2Icon;
  title: string;
  text: string;
  external?: boolean;
  featured?: boolean;
}) {
  const body = (
    <>
      <span
        className={cn(
          "inline-flex size-11 items-center justify-center rounded-2xl",
          featured ? "bg-sky text-navy-deep" : "bg-sky-mist text-navy",
        )}
      >
        <Icon className="size-5" aria-hidden="true" />
      </span>
      <span className="mt-4 flex items-start gap-1.5 font-semibold text-navy">
        {title}
        {external && (
          <>
            <ExternalLinkIcon className="mt-1 size-3.5 shrink-0 text-sky-ink" aria-hidden="true" />
            <span className="sr-only">(official site, opens in a new tab)</span>
          </>
        )}
      </span>
      <span className="mt-1.5 block text-sm leading-6 text-muted-foreground">{text}</span>
    </>
  );
  const className = cn(
    "flex h-full flex-col rounded-3xl border bg-white p-6 transition duration-300 hover:-translate-y-0.5 hover:border-sky/50 hover:shadow-lg motion-reduce:transition-none motion-reduce:hover:translate-y-0",
    featured && "border-sky/40 bg-linear-to-br from-sky-mist to-white",
  );
  return (
    <li className={cn("route-reveal", featured && "sm:col-span-2")}>
      {external ? (
        <a href={href} target="_blank" rel="noopener" className={className}>
          {body}
        </a>
      ) : (
        <Link href={href} className={className}>
          {body}
        </Link>
      )}
    </li>
  );
}
