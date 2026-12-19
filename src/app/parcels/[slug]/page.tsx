import type { Metadata } from "next";
import { cache, Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { io } from "next/cache";
import {
  CalendarCheckIcon,
  CheckIcon,
  ChevronRightIcon,
  FlagIcon,
  InfoIcon,
  PackageIcon,
  PlaneIcon,
  ScaleIcon,
  ShieldAlertIcon,
  ShieldCheckIcon,
  WalletIcon,
} from "lucide-react";
import { ContactMethodIcons } from "@/components/listings/contact-method-icons";
import { ContactReveal } from "@/components/listings/contact-reveal";
import { ReportListing } from "@/components/listings/report-listing";
import { SampleBadge } from "@/components/listings/sample-badge";
import { SaveListingButton, type SaveState } from "@/components/listings/save-listing-button";
import { ShareButton } from "@/components/listings/share-button";
import { MessageTraveller, type MessageBoxState } from "@/components/messages/message-traveller";
import { ParcelCard } from "@/components/parcels/parcel-card";
import { brand } from "@/config/brand.config";
import { env } from "@/env";
import { getDb } from "@/db";
import { formatDate, formatKg, publicName, timeAgo } from "@/lib/format";
import { formatMoney } from "@/lib/listing-rules";
import { parcelsHref } from "@/lib/parcel-search-params";
import { pageMetadata } from "@/lib/seo";
import { cn } from "@/lib/utils";
import { PARCEL_DECLARATIONS } from "@/lib/validation/parcel-request";
import { getCurrentUser } from "@/server/auth";
import { savedListingIds } from "@/server/listings/saved";
import { messagingStateForListing } from "@/server/messaging/service";
import {
  getParcelRequestBySlug,
  getSimilarParcelRequests,
  type ParcelRequestDetail,
} from "@/server/parcels/search";

const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000";

/** Origin, plane, destination, as on the luggage space page. */
const ROUTE_GRID = "grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] gap-3 sm:gap-6";

const includeDemo = env.APP_ENV !== "production";
const SLUG = /^[a-z0-9-]{3,120}$/;

/** Public view of a request (no viewer), shared by metadata and the page. */
const loadPublic = cache(async (slug: string) =>
  SLUG.test(slug) ? getParcelRequestBySlug(getDb(), slug, { includeDemo }) : null,
);

const routeTitle = (r: ParcelRequestDetail) => `${r.originCity} to ${r.destinationCity}`;

export async function generateMetadata(props: PageProps<"/parcels/[slug]">): Promise<Metadata> {
  const { slug } = await props.params;
  await io(); // visibility depends on the current time
  const r = await loadPublic(slug);
  if (!r) return { title: "Parcel request not found", robots: { index: false } };

  const title = `Parcel request: ${r.itemName}, ${routeTitle(r)}`;
  const description =
    `${r.itemName} (about ${formatKg(r.weightKg)}) needs carrying from ${r.originCity}, ${r.originCountry} ` +
    `to ${r.destinationCity}, ${r.destinationCountry}, by ${formatDate(r.neededByDate, "long")}. ` +
    `Travelling this route? Contact the sender on ${brand.name}.`;
  const indexable = r.visibility === "live" && !r.isDemo;
  return {
    ...pageMetadata({ title, description, path: `/parcels/${r.slug}` }),
    robots: indexable ? undefined : { index: false, follow: false },
  };
}

export default function ParcelRequestPage(props: PageProps<"/parcels/[slug]">) {
  return (
    <Suspense fallback={<RequestSkeleton />}>
      <ParcelRequest params={props.params} />
    </Suspense>
  );
}

async function ParcelRequest({ params }: Pick<PageProps<"/parcels/[slug]">, "params">) {
  const { slug } = await params;
  if (!SLUG.test(slug)) notFound();
  await io(); // visibility depends on the current time

  let found = await loadPublic(slug);
  const viewer = await getCurrentUser();
  // Requests held for review are visible to their sender only, as a preview.
  if (!found && viewer) {
    found = await getParcelRequestBySlug(getDb(), slug, { includeDemo, viewerId: viewer.id });
  }
  if (!found) notFound();
  const r = found;

  const now = new Date();
  const db = getDb();
  const live = r.visibility === "live";
  const own = viewer?.id === r.publisherId;
  const path = `/parcels/${r.slug}`;
  const canReport = !r.isDemo && r.visibility !== "owner_preview" && !own;

  let saveState: SaveState | undefined;
  if (!viewer) {
    if (live) {
      saveState = { signedIn: false, signInHref: `/sign-in?next=${encodeURIComponent(path)}` };
    }
  } else if (!own) {
    const saved = (await savedListingIds(db, viewer.id, [r.id])).has(r.id);
    if (live || saved) saveState = { signedIn: true, saved };
  }

  const revealMethods = r.contactMethods.filter((m) => m !== "messaging");
  let messageState: MessageBoxState | null = null;
  if (live && r.contactMethods.includes("messaging")) {
    if (r.isDemo) messageState = { kind: "sample" };
    else if (!viewer) {
      messageState = {
        kind: "signed_out",
        signInHref: `/sign-in?next=${encodeURIComponent(`${path}#message`)}`,
      };
    } else if (own) messageState = { kind: "own" };
    else if (!viewer.emailVerified) messageState = { kind: "unverified_email" };
    else {
      const m = await messagingStateForListing(db, viewer.id, r.id);
      messageState = m.conversationId
        ? { kind: "existing", conversationId: m.conversationId }
        : m.blocked
          ? { kind: "blocked" }
          : { kind: "can_start" };
    }
  }

  const similar = live ? await getSimilarParcelRequests(db, r, { now, includeDemo }) : [];
  const routeSearch = parcelsHref({
    from: r.originCountry,
    to: r.destinationCountry,
    sort: "needed_soonest",
    page: 1,
  });

  // Breadcrumbs for search results, only on pages search engines may index.
  const breadcrumbs = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { name: "Home", path: "/" },
      { name: "Parcel requests", path: "/parcels" },
      { name: r.itemName, path },
    ].map((b, i) => ({
      "@type": "ListItem",
      position: i + 1,
      name: b.name,
      item: new URL(b.path, siteUrl).toString(),
    })),
  };

  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-8 sm:px-6 lg:px-8 lg:py-12">
      {live && !r.isDemo && (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify(breadcrumbs).replace(/</g, "\\u003c"),
          }}
        />
      )}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          href="/parcels"
          className="inline-flex items-center gap-1 text-sm font-medium text-sky-ink hover:underline"
        >
          <ChevronRightIcon className="size-4 rotate-180" aria-hidden="true" /> All parcel requests
        </Link>
        <ShareButton title={`${r.itemName}, ${routeTitle(r)} on ${brand.name}`} path={path} />
      </div>

      <StatusNotice request={r} />

      {/* Phones: summary, then contact, then details. Desktop: contact box on the right. */}
      <div className="mt-6 grid gap-8 lg:grid-cols-[minmax(0,1fr)_360px]">
        <header className="relative min-w-0 overflow-hidden rounded-3xl bg-linear-to-br from-navy via-navy to-navy-deep p-6 text-white shadow-lg sm:p-8 lg:col-start-1">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-28 -right-24 size-80 rounded-full bg-amber-300/20 blur-3xl"
          />
          <div className="relative">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="flex items-center gap-2 text-xs font-semibold tracking-[0.18em] text-amber-300 uppercase">
                <PackageIcon className="size-4" aria-hidden="true" /> Parcel request
              </p>
              <div className="flex items-center gap-2">
                {r.isDemo && <SampleBadge />}
                {saveState && (
                  <SaveListingButton
                    listingId={r.id}
                    state={saveState}
                    variant="hero"
                    noun="request"
                  />
                )}
              </div>
            </div>

            <h1 className="mt-4 text-2xl leading-tight font-bold break-words sm:text-4xl">
              {r.itemName}
            </h1>

            <p className={cn(ROUTE_GRID, "mt-6 items-center")}>
              <span className="text-lg leading-tight font-semibold break-words sm:text-2xl">
                {r.originCity}
                <span className="block text-sm font-normal text-white/70">{r.originCountry}</span>
              </span>
              <span aria-hidden="true" className="flex items-center gap-1.5 text-amber-300">
                <span className="hidden h-px w-10 border-t-2 border-dashed border-amber-300/60 sm:block" />
                <span className="parcel-plane inline-flex size-9 items-center justify-center rounded-full bg-white/10 ring-1 ring-white/20">
                  <PlaneIcon className="size-4" />
                </span>
                <span className="hidden h-px w-10 border-t-2 border-dashed border-amber-300/60 sm:block" />
              </span>
              <span className="sr-only"> to </span>
              <span className="text-right text-lg leading-tight font-semibold break-words sm:text-2xl">
                {r.destinationCity}
                <span className="block text-sm font-normal text-white/70">
                  {r.destinationCountry}
                </span>
              </span>
            </p>

            <ul className="mt-7 flex flex-wrap gap-2 border-t border-white/15 pt-5 text-sm">
              <HeroChip icon={CalendarCheckIcon}>Needed by {formatDate(r.neededByDate)}</HeroChip>
              <HeroChip icon={ScaleIcon}>About {formatKg(r.weightKg)}</HeroChip>
              {live && (
                <li>
                  <Link
                    href={routeSearch}
                    className="inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 font-medium text-amber-200 ring-1 ring-amber-300/40 transition-colors hover:bg-amber-300/15 hover:text-white"
                  >
                    More requests {r.originCountry} to {r.destinationCountry}
                    <ChevronRightIcon className="size-4" aria-hidden="true" />
                  </Link>
                </li>
              )}
            </ul>
          </div>
        </header>

        <aside className="space-y-4 lg:sticky lg:top-24 lg:col-start-2 lg:row-span-2 lg:row-start-1 lg:self-start">
          <div className="overflow-hidden rounded-3xl border border-amber-200/70 bg-white shadow-lg shadow-navy/5">
            <div className="border-b border-amber-100 bg-linear-to-br from-amber-50 to-white px-5 pt-5 pb-4 sm:px-6">
              <p className="flex items-center gap-1.5 text-xs font-semibold tracking-wide text-amber-800 uppercase">
                <WalletIcon className="size-3.5" aria-hidden="true" /> Sender’s budget
              </p>
              {r.budgetMinor !== null ? (
                <p className="mt-1 text-3xl font-bold text-navy">
                  {formatMoney(r.budgetMinor, r.currencyCode, r.minorUnits)}
                  <span className="text-base font-normal text-muted-foreground"> in total</span>
                </p>
              ) : (
                <p className="mt-1 text-2xl font-bold text-navy">Open to offers</p>
              )}
              <p className="mt-2 text-xs text-muted-foreground">
                Agree any amount directly with the sender. Posting a request is free.
              </p>
            </div>

            <div className="p-5 sm:p-6">
              <div className="mb-5 flex items-center gap-3 border-b pb-5">
                <span
                  aria-hidden="true"
                  className="inline-flex size-11 shrink-0 items-center justify-center rounded-full bg-linear-to-br from-amber-400 to-navy text-base font-semibold text-white ring-4 ring-amber-50"
                >
                  {(publicName(r.publisherName).trim()[0] ?? "?").toUpperCase()}
                </span>
                <div className="min-w-0 text-sm">
                  <p className="font-semibold text-navy">{publicName(r.publisherName)}</p>
                  <p className="text-muted-foreground">
                    Member since{" "}
                    {new Intl.DateTimeFormat("en-GB", { month: "long", year: "numeric" }).format(
                      r.publisherSince,
                    )}
                    {r.publishedAt && <> · posted {timeAgo(r.publishedAt, now)}</>}
                  </p>
                </div>
              </div>

              {live ? (
                <div className="space-y-4">
                  {revealMethods.length > 0 && (
                    <ContactReveal
                      listingId={r.id}
                      routeLabel={`parcel request, ${r.itemName}, ${routeTitle(r)}`}
                      methods={revealMethods}
                      contactRole="sender"
                    />
                  )}
                  {messageState && (
                    <MessageTraveller
                      listingId={r.id}
                      travellerName={publicName(r.publisherName)}
                      state={messageState}
                      noun="request"
                    />
                  )}
                </div>
              ) : (
                <div className="space-y-2 text-sm text-muted-foreground">
                  <ContactMethodIcons methods={r.contactMethods} />
                  <p>Contact details are only available while a request is live.</p>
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
                  Inspect everything yourself. Never carry anything sealed.
                </p>
              </div>
            </div>
            {canReport && (
              <a
                href="#report"
                className="group flex items-center justify-between gap-3 border-t bg-muted/40 px-4 py-3 text-sm font-medium text-muted-foreground transition-colors outline-none hover:bg-red-50 hover:text-red-700 focus-visible:bg-red-50 focus-visible:text-red-700"
              >
                <span className="flex items-center gap-2.5">
                  <span className="inline-flex size-8 items-center justify-center rounded-full bg-white text-muted-foreground ring-1 ring-border transition-colors group-hover:text-red-600 group-hover:ring-red-200">
                    <FlagIcon className="size-3.5" aria-hidden="true" />
                  </span>
                  Report this request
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
            aria-labelledby="contents"
            className="rounded-3xl border bg-white p-5 shadow-sm sm:p-7"
          >
            <h2 id="contents" className="font-display text-lg font-semibold text-navy">
              What’s in the parcel
            </h2>
            <p className="mt-3 border-l-2 border-amber-300 pl-4 leading-7 whitespace-pre-line text-foreground/90">
              {r.contents}
            </p>
            <dl className="mt-5 grid gap-4 border-t pt-5 text-sm sm:grid-cols-2">
              <div>
                <dt className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
                  Approximate weight
                </dt>
                <dd className="font-medium text-navy">{formatKg(r.weightKg)}</dd>
              </div>
              <div>
                <dt className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
                  Needed in {r.destinationCity} by
                </dt>
                <dd className="font-medium text-navy">{formatDate(r.neededByDate, "long")}</dd>
              </div>
            </dl>
          </section>

          {r.notes && (
            <section
              aria-labelledby="notes"
              className="rounded-3xl border bg-white p-5 shadow-sm sm:p-7"
            >
              <h2 id="notes" className="font-display text-lg font-semibold text-navy">
                Handover notes
              </h2>
              <p className="mt-3 border-l-2 border-sky/40 pl-4 leading-7 whitespace-pre-line text-foreground/90">
                {r.notes}
              </p>
            </section>
          )}

          <section
            aria-labelledby="declarations"
            className="rounded-3xl border border-emerald-200/80 bg-linear-to-br from-emerald-50/70 to-white p-5 text-sm leading-6 shadow-sm sm:p-7"
          >
            <h2
              id="declarations"
              className="flex items-center gap-3 font-semibold text-emerald-950"
            >
              <span className="inline-flex size-9 items-center justify-center rounded-xl bg-emerald-100 text-emerald-700">
                <ShieldCheckIcon className="size-4" aria-hidden="true" />
              </span>
              What the sender confirmed
            </h2>
            <ul className="mt-4 space-y-2.5 text-emerald-950/90">
              {Object.values(PARCEL_DECLARATIONS).map((text) => (
                <li key={text} className="flex gap-3">
                  <CheckIcon className="mt-1 size-4 shrink-0 text-emerald-600" aria-hidden="true" />
                  <span>{text}</span>
                </li>
              ))}
            </ul>
            <p className="mt-4 text-xs text-emerald-950/70">
              These are the sender’s own statements. {brand.name} hasn’t checked the parcel or the
              sender’s identity.
            </p>
          </section>

          <section
            aria-labelledby="before-you-carry"
            className="rounded-3xl border border-amber-200/80 bg-linear-to-br from-amber-50 to-white p-5 text-sm leading-6 shadow-sm sm:p-7"
          >
            <h2
              id="before-you-carry"
              className="flex items-center gap-3 font-semibold text-amber-950"
            >
              <span className="inline-flex size-9 items-center justify-center rounded-xl bg-amber-100 text-amber-700">
                <ShieldAlertIcon className="size-4" aria-hidden="true" />
              </span>
              Before you agree to carry it
            </h2>
            <ul className="mt-4 space-y-2.5 text-amber-950/90">
              {[
                "Open and inspect everything before you agree. Refuse anything sealed, wrapped or that you can’t check.",
                "You’re responsible for what’s in your luggage. Your airline’s baggage allowance and both countries’ customs rules apply.",
                `${brand.name} only lists requests. We don’t handle items, payments or deliveries.`,
              ].map((text) => (
                <li key={text} className="flex gap-3">
                  <CheckIcon className="mt-1 size-4 shrink-0 text-amber-600" aria-hidden="true" />
                  <span>{text}</span>
                </li>
              ))}
            </ul>
            <div className="mt-5 flex flex-wrap gap-2">
              <Link
                href="/safety"
                className="inline-flex items-center gap-1 rounded-full bg-white px-4 py-2 font-medium text-navy shadow-xs ring-1 ring-amber-200 transition-colors hover:bg-amber-50"
              >
                Read our safety guide <ChevronRightIcon className="size-4" aria-hidden="true" />
              </Link>
              <Link
                href="/help/carrying-items-for-others"
                className="inline-flex items-center gap-1 rounded-full bg-white px-4 py-2 font-medium text-navy shadow-xs ring-1 ring-amber-200 transition-colors hover:bg-amber-50"
              >
                Carrying items for others <ChevronRightIcon className="size-4" aria-hidden="true" />
              </Link>
            </div>
          </section>

          {canReport && (
            <ReportListing listingId={r.id} signedIn={Boolean(viewer)} noun="request" />
          )}
        </div>
      </div>

      {similar.length > 0 && (
        <section aria-labelledby="similar" className="mt-14 border-t pt-10">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <h2 id="similar" className="font-display text-xl font-semibold text-navy">
              More requests from {r.originCountry} to {r.destinationCountry}
            </h2>
            <Link href={routeSearch} className="text-sm font-medium text-sky-ink hover:underline">
              See all
            </Link>
          </div>
          <ul className="mt-5 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {similar.map((s) => (
              <li key={s.id} className="route-reveal">
                <ParcelCard request={s} now={now} />
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

function HeroChip({ icon: Icon, children }: { icon: typeof ScaleIcon; children: React.ReactNode }) {
  return (
    <li className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3.5 py-1.5 ring-1 ring-white/15">
      <Icon className="size-4 text-amber-300" aria-hidden="true" />
      <span className="font-medium">{children}</span>
    </li>
  );
}

function StatusNotice({ request }: { request: ParcelRequestDetail }) {
  if (request.visibility === "live") return null;
  const notices: Record<Exclude<ParcelRequestDetail["visibility"], "live">, string> = {
    paused: "The sender has paused this request, so it isn’t taking enquiries right now.",
    ended: "This request has passed its date or ended. It’s no longer taking enquiries.",
    owner_preview:
      "Preview: only you can see this page. It becomes public once the request is live.",
  };
  return (
    <div
      role="status"
      className="mt-6 flex items-start gap-2 rounded-xl border border-sky/30 bg-sky-mist px-4 py-3 text-sm text-navy"
    >
      <InfoIcon className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
      <p>
        {notices[request.visibility]}{" "}
        {request.visibility !== "owner_preview" && (
          <Link href="/parcels" className="font-medium underline underline-offset-4">
            Find other requests
          </Link>
        )}
      </p>
    </div>
  );
}

function RequestSkeleton() {
  return (
    <div
      className="mx-auto w-full max-w-6xl animate-pulse px-4 py-12 sm:px-6 lg:px-8"
      aria-busy="true"
      aria-label="Loading parcel request"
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
