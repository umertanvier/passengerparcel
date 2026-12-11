import type { Metadata } from "next";
import { cache, Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { io } from "next/cache";
import { after } from "next/server";
import {
  ArrowRightIcon,
  BadgeCheckIcon,
  CalendarClockIcon,
  CalendarIcon,
  FlagIcon,
  InfoIcon,
  LifeBuoyIcon,
  PlaneIcon,
  PlaneLandingIcon,
  ScaleIcon,
  ShieldAlertIcon,
  UserRoundIcon,
} from "lucide-react";
import { BackToResults } from "@/components/listings/back-to-results";
import { ContactMethodIcons } from "@/components/listings/contact-method-icons";
import { ContactReveal } from "@/components/listings/contact-reveal";
import { MessageTraveller, type MessageBoxState } from "@/components/messages/message-traveller";
import { messagingStateForListing } from "@/server/messaging/service";
import { SampleBadge } from "@/components/listings/sample-badge";
import { ReportListing } from "@/components/listings/report-listing";
import { ShareButton } from "@/components/listings/share-button";
import { brand } from "@/config/brand.config";
import { env } from "@/env";
import { getDb } from "@/db";
import { formatDate, formatKg, publicName, timeAgo } from "@/lib/format";
import { formatMoney } from "@/lib/listing-rules";
import { getCurrentUser } from "@/server/auth";
import { logSearchClick } from "@/server/listings/analytics";
import { getListingBySlug, type ListingDetail } from "@/server/listings/search";
import { getMainEmergencyNumber } from "@/server/help/service";
import { describeServices, telHref } from "@/lib/help";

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

  const title = `${routeTitle(l)}, ${formatDate(l.departureDate)}`;
  const description =
    `${formatKg(l.capacityKg)} of luggage space from ${l.originCity}, ${l.originCountry} to ` +
    `${l.destinationCity}, ${l.destinationCountry}, departing ${formatDate(l.departureDate, "long")}, ` +
    `at ${formatMoney(l.pricePerKgMinor, l.currencyCode, l.minorUnits)} per kg. ` +
    `Contact the traveller directly on ${brand.name}.`;
  const indexable = l.visibility === "live" && !l.isDemo;
  return {
    title,
    description,
    alternates: { canonical: `/listings/${l.slug}` },
    robots: indexable ? undefined : { index: false, follow: false },
    openGraph: { title, description, type: "website", url: `/listings/${l.slug}` },
    twitter: { card: "summary", title, description },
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
  const live = listing.visibility === "live";
  const canReport =
    !listing.isDemo && listing.visibility !== "owner_preview" && viewer?.id !== listing.publisherId;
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
        <header className="min-w-0 lg:col-start-1">
          {listing.isDemo && (
            <div className="mb-3">
              <SampleBadge />
            </div>
          )}
          <h1 className="flex flex-wrap items-center gap-x-3 gap-y-1 text-3xl font-bold text-navy sm:text-4xl">
            <span>{listing.originCity}</span>
            <ArrowRightIcon className="size-7 text-sky" aria-hidden="true" />
            <span className="sr-only"> to </span>
            <span>{listing.destinationCity}</span>
          </h1>
          <p className="mt-2 text-muted-foreground">
            {listing.originCountry} to {listing.destinationCountry}
          </p>
        </header>
        <aside className="space-y-4 lg:sticky lg:top-24 lg:col-start-2 lg:row-span-2 lg:row-start-1 lg:self-start">
          <div className="rounded-2xl border bg-white p-5 shadow-sm sm:p-6">
            <p className="text-3xl font-bold text-navy">
              {price}
              <span className="text-base font-normal text-muted-foreground"> per kg</span>
            </p>
            <p className="mt-1 text-sm text-muted-foreground">
              Asking price. Agree the final amount with the traveller.
            </p>

            <div className="my-5 flex items-center gap-3 border-y py-4">
              <span className="inline-flex size-10 items-center justify-center rounded-full bg-navy text-white">
                <UserRoundIcon className="size-5" aria-hidden="true" />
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
                {listing.phoneVerified && (
                  <p className="mt-0.5 flex items-center gap-1 text-xs font-medium text-emerald-700">
                    <BadgeCheckIcon className="size-3.5" aria-hidden="true" /> Phone number verified
                    by text
                  </p>
                )}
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

          {canReport && (
            <a
              href="#report"
              className="flex items-center justify-center gap-1.5 text-sm text-muted-foreground hover:text-navy"
            >
              <FlagIcon className="size-3.5" aria-hidden="true" /> Report this listing
            </a>
          )}
        </aside>
        <div className="min-w-0 space-y-8 lg:col-start-1">
          <dl className="grid gap-4 rounded-2xl border bg-white p-5 sm:grid-cols-2 sm:p-6">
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

          {listing.description && (
            <section aria-labelledby="about-trip">
              <h2 id="about-trip" className="font-display text-lg font-semibold text-navy">
                About this trip
              </h2>
              <p className="mt-2 leading-7 whitespace-pre-line text-foreground/90">
                {listing.description}
              </p>
            </section>
          )}
          {listing.routeNotes && (
            <section aria-labelledby="route-notes">
              <h2 id="route-notes" className="font-display text-lg font-semibold text-navy">
                Route notes
              </h2>
              <p className="mt-2 leading-7 whitespace-pre-line text-foreground/90">
                {listing.routeNotes}
              </p>
            </section>
          )}

          <section
            aria-labelledby="stay-safe"
            className="rounded-2xl border border-amber-200 bg-amber-50/70 p-5 text-sm leading-6"
          >
            <h2 id="stay-safe" className="flex items-center gap-2 font-semibold text-amber-950">
              <ShieldAlertIcon className="size-4" aria-hidden="true" /> Before you agree anything
            </h2>
            <ul className="mt-2 list-disc space-y-1 pl-5 text-amber-950/90">
              <li>
                {brand.name} only lists trips. We don’t handle items, payments or deliveries, and we
                haven’t checked this traveller’s identity.
              </li>
              <li>Travellers should inspect everything they carry, and can say no to anything.</li>
              <li>
                Follow airline, customs and local rules. Some items are banned or need declaring.
              </li>
            </ul>
            <Link
              href="/safety"
              className="mt-3 inline-block font-medium text-navy underline underline-offset-4"
            >
              Read our safety guide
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
      className="rounded-2xl border bg-white p-5 text-sm leading-6"
    >
      <h2 id="trip-help" className="flex items-center gap-2 font-semibold text-navy">
        <LifeBuoyIcon className="size-4" aria-hidden="true" /> Travelling to {countryName}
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
      <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1">
        <Link
          href={`/help/countries/${countryCode.toLowerCase()}`}
          className="font-medium text-navy underline underline-offset-4"
        >
          Travel help for {countryName}
        </Link>
        <Link
          href="/help/carrying-items-for-others"
          className="font-medium text-navy underline underline-offset-4"
        >
          Carrying items for others
        </Link>
      </div>
    </section>
  );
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
    <div className="relative min-h-9 pl-12">
      <dt className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
        <span
          aria-hidden="true"
          className="absolute top-0 left-0 inline-flex size-9 items-center justify-center rounded-xl bg-sky-mist text-navy"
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
