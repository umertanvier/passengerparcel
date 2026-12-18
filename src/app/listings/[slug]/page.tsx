import type { Metadata } from "next";
import { cache, Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { io } from "next/cache";
import { after } from "next/server";
import {
  CalendarClockIcon,
  CheckIcon,
  ChevronRightIcon,
  CalendarIcon,
  FlagIcon,
  InfoIcon,
  LifeBuoyIcon,
  PlaneIcon,
  PlaneLandingIcon,
  ScaleIcon,
  ShieldAlertIcon,
  ShieldCheckIcon,
} from "lucide-react";
import { BackToResults } from "@/components/listings/back-to-results";
import { ContactMethodIcons } from "@/components/listings/contact-method-icons";
import { ContactReveal } from "@/components/listings/contact-reveal";
import { MessageTraveller, type MessageBoxState } from "@/components/messages/message-traveller";
import { messagingStateForListing } from "@/server/messaging/service";
import { SampleBadge } from "@/components/listings/sample-badge";
import { ReportListing } from "@/components/listings/report-listing";
import { SaveListingButton, type SaveState } from "@/components/listings/save-listing-button";
import { savedListingIds } from "@/server/listings/saved";
import { ShareButton } from "@/components/listings/share-button";
import { brand } from "@/config/brand.config";
import { cn } from "@/lib/utils";
import { env } from "@/env";
import { getDb } from "@/db";
import { formatDate, formatKg, publicName, timeAgo } from "@/lib/format";
import { listingValueMinor } from "@/lib/fees";
import { getExchangeRate } from "@/server/payments/pricing-settings";
import { convertMinor, otherCurrency, type RatedCurrency } from "@/lib/currency";
import { formatMoney } from "@/lib/listing-rules";
import { pageMetadata } from "@/lib/seo";
import { launchRoute } from "@/content/routes";
import { routePath } from "@/lib/routes";
import { getCurrentUser } from "@/server/auth";
import { logSearchClick } from "@/server/listings/analytics";
import { getListingBySlug, type ListingDetail } from "@/server/listings/search";
import { getMainEmergencyNumber } from "@/server/help/service";
import { describeServices, telHref } from "@/lib/help";

/** Origin, plane, destination: shared by the city and country rows of the route header. */
const ROUTE_GRID = "grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] gap-3 sm:gap-6";

const includeDemo = env.APP_ENV !== "production";
const SLUG = /^[a-z0-9-]{3,120}$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Public view of a listing (no viewer), shared by metadata and the page. */
const loadPublic = cache(async (slug: string) =>
  SLUG.test(slug) ? getListingBySlug(getDb(), slug, { includeDemo }) : null,
);

function routeTitle(l: ListingDetail) {
  return `${l.originCity} to ${l.destinationCity}`;
}

export async function generateMetadata(props: PageProps<"/listings/[slug]">): Promise<Metadata> {
  const { slug } = await props.params;
  await io(); // visibility depends on the current time
  const l = await loadPublic(slug);
  if (!l) return { title: "Listing not found", robots: { index: false } };

  const title = `Luggage space ${routeTitle(l)}, ${formatDate(l.departureDate)}`;
  const description =
    `${formatKg(l.capacityKg)} of luggage space from ${l.originCity}, ${l.originCountry} to ` +
    `${l.destinationCity}, ${l.destinationCountry}, departing ${formatDate(l.departureDate, "long")}, ` +
    `at ${formatMoney(l.pricePerKgMinor, l.currencyCode, l.minorUnits)} per kg. ` +
    `Contact the traveller directly on ${brand.name}.`;
  const indexable = l.visibility === "live" && !l.isDemo;
  return {
    ...pageMetadata({ title, description, path: `/listings/${l.slug}` }),
    robots: indexable ? undefined : { index: false, follow: false },
  };
}

export default function ListingPage(props: PageProps<"/listings/[slug]">) {
  return (
    <Suspense fallback={<ListingSkeleton />}>
      <Listing params={props.params} searchParams={props.searchParams} />
    </Suspense>
  );
}

async function Listing({
  params,
  searchParams,
}: Pick<PageProps<"/listings/[slug]">, "params" | "searchParams">) {
  const [{ slug }, query] = await Promise.all([params, searchParams]);
  if (!SLUG.test(slug)) notFound();
  await io(); // visibility depends on the current time

  let l = await loadPublic(slug);
  const viewer = await getCurrentUser();
  if (!l) {
    // Unpaid listings are visible to their publisher only, as a preview.
    if (viewer) l = await getListingBySlug(getDb(), slug, { includeDemo, viewerId: viewer.id });
  }
  if (!l) notFound();
  const listing = l;

  // Opened from search results: count the click (after the response is sent).
  const searchRef = typeof query.s === "string" && UUID.test(query.s) ? query.s : null;
  if (searchRef && listing.visibility === "live") {
    after(() => logSearchClick(getDb(), searchRef, listing.id));
  }

  const now = new Date();
  const price = formatMoney(listing.pricePerKgMinor, listing.currencyCode, listing.minorUnits);
  // The price is in the traveller's own currency. The other one is only a guide.
  const rate = await getExchangeRate(getDb());
  const other = otherCurrency(listing.currencyCode);
  const approxPrice =
    other &&
    formatMoney(
      convertMinor(listing.pricePerKgMinor, listing.currencyCode as RatedCurrency, other, rate),
      other,
      2,
    );
  const live = listing.visibility === "live";
  const canReport =
    !listing.isDemo && listing.visibility !== "owner_preview" && viewer?.id !== listing.publisherId;
  // The star: members can save live listings (and unsave any they saved before).
  let saveState: SaveState | undefined;
  if (!viewer) {
    if (live) {
      saveState = {
        signedIn: false,
        signInHref: `/sign-in?next=${encodeURIComponent(`/listings/${listing.slug}`)}`,
      };
    }
  } else if (viewer.id !== listing.publisherId) {
    const saved = (await savedListingIds(getDb(), viewer.id, [listing.id])).has(listing.id);
    if (live || saved) saveState = { signedIn: true, saved };
  }
  const revealMethods = listing.contactMethods.filter((m) => m !== "messaging");
  const offersMessaging = listing.contactMethods.includes("messaging");
  let messageState: MessageBoxState | null = null;
  if (live && offersMessaging) {
    if (listing.isDemo) messageState = { kind: "sample" };
    else if (!viewer) {
      messageState = {
        kind: "signed_out",
        signInHref: `/sign-in?next=${encodeURIComponent(`/listings/${listing.slug}#message`)}`,
      };
    } else if (viewer.id === listing.publisherId) messageState = { kind: "own" };
    else if (!viewer.emailVerified) messageState = { kind: "unverified_email" };
    else {
      const m = await messagingStateForListing(getDb(), viewer.id, listing.id);
      messageState = m.conversationId
        ? { kind: "existing", conversationId: m.conversationId }
        : m.blocked
          ? { kind: "blocked" }
          : { kind: "can_start" };
    }
  }

  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-8 sm:px-6 lg:px-8 lg:py-12">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <BackToResults />
        <ShareButton
          title={`${routeTitle(listing)} on ${brand.name}`}
          path={`/listings/${listing.slug}`}
        />
      </div>

      <StatusNotice listing={listing} />

      {/* Phones: route, then price & contact, then details. Desktop: contact box on the right. */}
      <div className="mt-6 grid gap-8 lg:grid-cols-[minmax(0,1fr)_360px]">
        <header className="relative min-w-0 overflow-hidden rounded-3xl bg-linear-to-br from-navy via-navy to-navy-deep p-6 text-white shadow-lg sm:p-8 lg:col-start-1">
          {/* Soft glow, purely decorative. */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-28 -right-24 size-80 rounded-full bg-sky/25 blur-3xl"
          />
          <div className="relative">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-xs font-semibold tracking-[0.18em] text-sky uppercase">
                Luggage space available
              </p>
              <div className="flex items-center gap-2">
                {listing.isDemo && <SampleBadge />}
                {saveState && (
                  <SaveListingButton listingId={listing.id} state={saveState} variant="hero" />
                )}
              </div>
            </div>

            <h1 className={cn(ROUTE_GRID, "mt-6 items-center")}>
              <span className="text-2xl leading-tight font-bold break-words sm:text-4xl">
                {listing.originCity}
              </span>
              <span aria-hidden="true" className="flex items-center gap-1.5 text-sky sm:gap-2">
                <span className="hidden h-px w-10 border-t-2 border-dashed border-sky/60 sm:block lg:w-16" />
                <span className="inline-flex size-9 items-center justify-center rounded-full bg-white/10 ring-1 ring-white/20 sm:size-11">
                  <PlaneIcon className="size-4 sm:size-5" />
                </span>
                <span className="hidden h-px w-10 border-t-2 border-dashed border-sky/60 sm:block lg:w-16" />
              </span>
              <span className="sr-only"> to </span>
              <span className="text-right text-2xl leading-tight font-bold break-words sm:text-4xl">
                {listing.destinationCity}
              </span>
            </h1>
            <p className={cn(ROUTE_GRID, "mt-1 text-sm text-white/70")}>
              <span>{listing.originCountry}</span>
              <span aria-hidden="true" />
              <span className="sr-only"> to </span>
              <span className="text-right">{listing.destinationCountry}</span>
            </p>

            <ul className="mt-7 flex flex-wrap gap-2 border-t border-white/15 pt-5 text-sm">
              <HeroChip icon={CalendarIcon}>
                {formatDate(listing.departureDate)}
                {listing.departureTime && <> · {listing.departureTime}</>}
              </HeroChip>
              <HeroChip icon={ScaleIcon}>{formatKg(listing.capacityKg)} available</HeroChip>
              {(listing.visibility === "live" ||
                launchRoute(listing.originCountryCode, listing.destinationCountryCode)) && (
                <li>
                  <Link
                    href={routePath(
                      { code: listing.originCountryCode, name: listing.originCountry },
                      { code: listing.destinationCountryCode, name: listing.destinationCountry },
                    )}
                    className="inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 font-medium text-sky ring-1 ring-sky/40 transition-colors hover:bg-sky/15 hover:text-white"
                  >
                    More trips {listing.originCountry} to {listing.destinationCountry}
                    <ChevronRightIcon className="size-4" aria-hidden="true" />
                  </Link>
                </li>
              )}
            </ul>
          </div>
        </header>
        <aside className="space-y-4 lg:sticky lg:top-24 lg:col-start-2 lg:row-span-2 lg:row-start-1 lg:self-start">
          <div className="overflow-hidden rounded-3xl border border-sky/20 bg-white shadow-lg shadow-navy/5">
            <div className="border-b border-sky/15 bg-linear-to-br from-sky-mist to-white px-5 pt-5 pb-4 sm:px-6">
              <p className="text-xs font-semibold tracking-wide text-sky-ink uppercase">
                Asking price
              </p>
              <p className="mt-1 text-3xl font-bold text-navy">
                {price}
                <span className="text-base font-normal text-muted-foreground"> per kg</span>
              </p>
              {approxPrice && (
                <p className="mt-1 text-sm text-muted-foreground">
                  About {approxPrice} per kg{" "}
                  <span className="text-xs">
                    (a guide only, at US$1 = CA${rate.usdToCad}, {rate.source})
                  </span>
                </p>
              )}
              <p className="mt-2 flex items-center justify-between gap-3 rounded-xl bg-white/80 px-3 py-2 text-sm ring-1 ring-sky/15">
                <span className="text-muted-foreground">All {formatKg(listing.capacityKg)}</span>
                <span className="font-semibold text-navy">
                  {formatMoney(
                    listingValueMinor(listing.capacityKg, listing.pricePerKgMinor),
                    listing.currencyCode,
                    listing.minorUnits,
                  )}
                </span>
              </p>
              <p className="mt-2 text-xs text-muted-foreground">
                Agree the final amount directly with the traveller.
              </p>
            </div>

            <div className="p-5 sm:p-6">
              <div className="mb-5 flex items-center gap-3 border-b pb-5">
                <span
                  aria-hidden="true"
                  className="inline-flex size-11 shrink-0 items-center justify-center rounded-full bg-linear-to-br from-sky to-navy text-base font-semibold text-white ring-4 ring-sky-mist"
                >
                  {initial(publicName(listing.publisherName))}
                </span>
                <div className="min-w-0 text-sm">
                  <p className="font-semibold text-navy">{publicName(listing.publisherName)}</p>
                  <p className="text-muted-foreground">
                    Member since{" "}
                    {new Intl.DateTimeFormat("en-GB", { month: "long", year: "numeric" }).format(
                      listing.publisherSince,
                    )}
                    {listing.publishedAt && <> · posted {timeAgo(listing.publishedAt, now)}</>}
                  </p>
                </div>
              </div>

              {live ? (
                <div className="space-y-4">
                  {revealMethods.length > 0 && (
                    <ContactReveal
                      listingId={listing.id}
                      routeLabel={`${routeTitle(listing)}, ${formatDate(listing.departureDate)}`}
                      methods={revealMethods}
                    />
                  )}
                  {messageState && (
                    <MessageTraveller
                      listingId={listing.id}
                      travellerName={publicName(listing.publisherName)}
                      state={messageState}
                    />
                  )}
                </div>
              ) : (
                <div className="space-y-2 text-sm text-muted-foreground">
                  <ContactMethodIcons methods={listing.contactMethods} />
                  <p>Contact details are only available while a listing is live.</p>
                </div>
              )}
            </div>
          </div>

          <div className="overflow-hidden rounded-2xl border bg-white shadow-xs">
            <div className="flex items-start gap-3 px-4 py-3.5">
              <span className="inline-flex size-8 shrink-0 items-center justify-center rounded-full bg-emerald-50 text-emerald-600 ring-1 ring-emerald-100">
                <ShieldCheckIcon className="size-4" aria-hidden="true" />
              </span>
              <div className="min-w-0 text-xs leading-5">
                <p className="text-sm font-semibold text-navy">Stay safe</p>
                <p className="text-muted-foreground">
                  Never pay in advance or share one-time codes.
                </p>
              </div>
            </div>
            {canReport && (
              <a
                href="#report"
                className="group flex items-center justify-between gap-3 border-t bg-muted/40 px-4 py-3 text-sm font-medium text-muted-foreground transition-colors outline-none hover:bg-red-50 hover:text-red-700 focus-visible:bg-red-50 focus-visible:text-red-700"
              >
                <span className="flex items-center gap-2.5">
                  <span className="inline-flex size-8 items-center justify-center rounded-full bg-white text-muted-foreground ring-1 ring-border transition-colors group-hover:text-red-600 group-hover:ring-red-200 group-focus-visible:text-red-600">
                    <FlagIcon className="size-3.5" aria-hidden="true" />
                  </span>
                  Report this listing
                </span>
                <ChevronRightIcon
                  className="size-4 transition-transform group-hover:translate-x-0.5"
                  aria-hidden="true"
                />
              </a>
            )}
          </div>
        </aside>
        <div className="min-w-0 space-y-8 lg:col-start-1">
          <section
            aria-labelledby="trip-details"
            className="rounded-3xl border bg-white p-5 shadow-sm sm:p-7"
          >
            <h2 id="trip-details" className="font-display text-lg font-semibold text-navy">
              Trip details
            </h2>
            <dl className="mt-5 grid gap-x-6 gap-y-5 sm:grid-cols-2">
              <Fact icon={CalendarIcon} label="Departure">
                {formatDate(listing.departureDate, "long")}
                {listing.departureTime && <> at {listing.departureTime}</>}
              </Fact>
              {listing.arrivalDate && (
                <Fact icon={PlaneLandingIcon} label="Arrival">
                  {formatDate(listing.arrivalDate, "long")}
                </Fact>
              )}
              <Fact icon={ScaleIcon} label="Space available">
                {formatKg(listing.capacityKg)}
              </Fact>
              {listing.airlineName && (
                <Fact icon={PlaneIcon} label="Airline">
                  {listing.airlineName}
                </Fact>
              )}
              <Fact icon={CalendarClockIcon} label="Enquiries until">
                {formatDate(listing.enquiryDeadline, "long")}
              </Fact>
            </dl>
          </section>

          {listing.description && (
            <section
              aria-labelledby="about-trip"
              className="rounded-3xl border bg-white p-5 shadow-sm sm:p-7"
            >
              <h2 id="about-trip" className="font-display text-lg font-semibold text-navy">
                About this trip
              </h2>
              <p className="mt-3 border-l-2 border-sky/40 pl-4 leading-7 whitespace-pre-line text-foreground/90">
                {listing.description}
              </p>
            </section>
          )}
          {listing.routeNotes && (
            <section
              aria-labelledby="route-notes"
              className="rounded-3xl border bg-white p-5 shadow-sm sm:p-7"
            >
              <h2 id="route-notes" className="font-display text-lg font-semibold text-navy">
                Route notes
              </h2>
              <p className="mt-3 border-l-2 border-sky/40 pl-4 leading-7 whitespace-pre-line text-foreground/90">
                {listing.routeNotes}
              </p>
            </section>
          )}

          <section
            aria-labelledby="stay-safe"
            className="rounded-3xl border border-amber-200/80 bg-linear-to-br from-amber-50 to-white p-5 text-sm leading-6 shadow-sm sm:p-7"
          >
            <h2 id="stay-safe" className="flex items-center gap-3 font-semibold text-amber-950">
              <span className="inline-flex size-9 items-center justify-center rounded-xl bg-amber-100 text-amber-700">
                <ShieldAlertIcon className="size-4" aria-hidden="true" />
              </span>
              Before you agree anything
            </h2>
            <ul className="mt-4 space-y-2.5 text-amber-950/90">
              {[
                `${brand.name} only lists trips. We don’t handle items, payments or deliveries, and we haven’t checked this traveller’s identity.`,
                "Travellers should inspect everything they carry, and can say no to anything.",
                "Follow airline, customs and local rules. Some items are banned or need declaring.",
              ].map((text) => (
                <li key={text} className="flex gap-3">
                  <CheckIcon className="mt-1 size-4 shrink-0 text-amber-600" aria-hidden="true" />
                  <span>{text}</span>
                </li>
              ))}
            </ul>
            <Link
              href="/safety"
              className="mt-5 inline-flex items-center gap-1 rounded-full bg-white px-4 py-2 font-medium text-navy shadow-xs ring-1 ring-amber-200 transition-colors hover:bg-amber-50"
            >
              Read our safety guide <ChevronRightIcon className="size-4" aria-hidden="true" />
            </Link>
          </section>
          <Suspense fallback={null}>
            <TripHelp
              countryCode={listing.destinationCountryCode}
              countryName={listing.destinationCountry}
            />
          </Suspense>
          {canReport && <ReportListing listingId={listing.id} signedIn={Boolean(viewer)} />}
        </div>
      </div>
    </div>
  );
}

/**
 * Trip-aware help (PLAN.md §7, idea 4): the destination's main emergency number,
 * if one has been reviewed, and links to its help page and the customs guide.
 */
async function TripHelp({
  countryCode,
  countryName,
}: {
  countryCode: string;
  countryName: string;
}) {
  const main = await getMainEmergencyNumber(getDb(), countryCode);
  return (
    <section
      aria-labelledby="trip-help"
      className="rounded-3xl border bg-white p-5 text-sm leading-6 shadow-sm sm:p-7"
    >
      <h2 id="trip-help" className="flex items-center gap-3 font-semibold text-navy">
        <span className="inline-flex size-9 items-center justify-center rounded-xl bg-sky-mist text-sky-ink">
          <LifeBuoyIcon className="size-4" aria-hidden="true" />
        </span>
        Travelling to {countryName}
      </h2>
      {main ? (
        <p className="mt-2 text-foreground/85">
          Emergency number:{" "}
          <a href={telHref(main.number)} className="font-bold text-navy tabular-nums">
            {main.number}
          </a>{" "}
          <span className="text-muted-foreground">
            ({describeServices(main.services).toLowerCase()})
          </span>
        </p>
      ) : (
        <p className="mt-2 text-muted-foreground">
          Check the local emergency number on official travel advice before you go.
        </p>
      )}
      <div className="mt-4 grid gap-2 sm:grid-cols-2">
        <HelpLink href={`/help/countries/${countryCode.toLowerCase()}`}>
          Travel help for {countryName}
        </HelpLink>
        <HelpLink href="/help/carrying-items-for-others">Carrying items for others</HelpLink>
      </div>
    </section>
  );
}

function HelpLink({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <Link
      href={href}
      className="group flex items-center justify-between gap-3 rounded-xl border bg-muted/40 px-4 py-3 font-medium text-navy transition-colors hover:border-sky/40 hover:bg-sky-mist"
    >
      {children}
      <ChevronRightIcon
        className="size-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:text-sky-ink"
        aria-hidden="true"
      />
    </Link>
  );
}

function HeroChip({
  icon: Icon,
  children,
}: {
  icon: typeof CalendarIcon;
  children: React.ReactNode;
}) {
  return (
    <li className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3.5 py-1.5 ring-1 ring-white/15">
      <Icon className="size-4 text-sky" aria-hidden="true" />
      <span className="font-medium">{children}</span>
    </li>
  );
}

/** First letter of the public name, for the avatar. */
function initial(name: string) {
  return (name.trim()[0] ?? "?").toUpperCase();
}

function StatusNotice({ listing }: { listing: ListingDetail }) {
  const notices: Record<Exclude<ListingDetail["visibility"], "live">, string> = {
    paused: "The traveller has paused this listing, so it isn’t taking enquiries right now.",
    ended: "This trip has departed or the listing has ended. It’s no longer taking enquiries.",
    owner_preview:
      "Preview: only you can see this page. It becomes public once the listing is live.",
  };
  if (listing.visibility === "live") return null;
  return (
    <div
      role="status"
      className="mt-6 flex items-start gap-2 rounded-xl border border-sky/30 bg-sky-mist px-4 py-3 text-sm text-navy"
    >
      <InfoIcon className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
      <p>
        {notices[listing.visibility]}{" "}
        {listing.visibility !== "owner_preview" && (
          <Link href="/explore" className="font-medium underline underline-offset-4">
            Find other trips
          </Link>
        )}
      </p>
    </div>
  );
}

function Fact({
  icon: Icon,
  label,
  children,
}: {
  icon: typeof CalendarIcon;
  label: string;
  children: React.ReactNode;
}) {
  return (
    // A <dl> group may only hold <dt> and <dd>, so the icon sits inside the <dt>.
    <div className="relative min-h-10 pl-14">
      <dt className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
        <span
          aria-hidden="true"
          className="absolute top-0 left-0 inline-flex size-10 items-center justify-center rounded-xl bg-sky-mist text-sky-ink ring-1 ring-sky/15"
        >
          <Icon className="size-4" />
        </span>
        {label}
      </dt>
      <dd className="font-medium text-navy">{children}</dd>
    </div>
  );
}

function ListingSkeleton() {
  return (
    <div
      className="mx-auto w-full max-w-6xl animate-pulse px-4 py-12 sm:px-6 lg:px-8"
      aria-busy="true"
      aria-label="Loading listing"
    >
      <div className="h-10 w-2/3 rounded-lg bg-muted" />
      <div className="mt-3 h-5 w-1/3 rounded bg-muted" />
      <div className="mt-8 grid gap-8 lg:grid-cols-[1fr_360px]">
        <div className="h-48 rounded-2xl bg-muted" />
        <div className="h-64 rounded-2xl bg-muted" />
      </div>
    </div>
  );
}
