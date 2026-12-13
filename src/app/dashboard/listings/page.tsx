import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { io } from "next/cache";
import { ArrowRightIcon, CalendarIcon, PlusIcon, ScaleIcon } from "lucide-react";
import { PageSkeleton } from "@/components/dashboard/page-skeleton";
import { FormAlert } from "@/components/forms/form-field";
import { ListingActions } from "@/components/listings/listing-actions";
import { buttonVariants } from "@/components/ui/button";
import { getDb } from "@/db";
import { formatMoney, STATUS_LABELS, type ListingStatus } from "@/lib/listing-rules";
import { cn } from "@/lib/utils";
import { requireUser } from "@/server/auth";
import { getPaymentProvider } from "@/server/payments";
import { getActiveTrial } from "@/server/payments/pricing-settings";
import { getMyListings, type MyListing } from "@/server/listings/service";

export const metadata: Metadata = { title: "My listings" };

export default function MyListingsPage(props: PageProps<"/dashboard/listings">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <MyListings searchParams={props.searchParams} />
    </Suspense>
  );
}

const STATUS_TONE: Record<ListingStatus, string> = {
  draft: "bg-muted text-muted-foreground",
  pending_payment: "bg-amber-100 text-amber-900",
  pending_moderation: "bg-sky-mist text-navy",
  published: "bg-emerald-100 text-emerald-900",
  paused: "bg-slate-200 text-slate-800",
  expired: "bg-muted text-muted-foreground",
  removed_by_publisher: "bg-muted text-muted-foreground",
  removed_by_admin: "bg-red-100 text-red-900",
  payment_failed: "bg-red-100 text-red-900",
};

const dateFormat = new Intl.DateTimeFormat("en-GB", {
  weekday: "short",
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "UTC",
});
const formatDate = (iso: string) => dateFormat.format(new Date(`${iso}T00:00:00Z`));

async function MyListings({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const user = await requireUser("/dashboard/listings");
  const [listings, query] = await Promise.all([getMyListings(getDb(), user.id), searchParams]);
  const current = listings.filter((l) => !["expired", "removed_by_publisher"].includes(l.status));
  const past = listings.filter((l) => ["expired", "removed_by_publisher"].includes(l.status));
  await io(); // the free period depends on the current time
  const free = (await getActiveTrial(getDb())) !== null;
  const paymentsOpen = getPaymentProvider() !== null;

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold text-navy">My listings</h1>
          <p className="mt-1 text-muted-foreground">
            Trips where you’re offering spare luggage space.
          </p>
        </div>
        <Link
          href="/dashboard/listings/new"
          className={cn(buttonVariants({ size: "lg" }), "rounded-xl")}
        >
          <PlusIcon className="size-4" aria-hidden="true" /> New listing
        </Link>
      </div>

      {query.created === "1" && (
        <FormAlert tone="success">
          {free
            ? "Listing saved. Click “Publish free” to put it live. There’s no fee during our launch trial."
            : paymentsOpen
              ? "Listing saved. It goes live once the listing fee is paid."
              : "Listing saved. It can’t be published yet because we don’t take payments at the moment. You haven’t been charged, and we’ll keep it here for you."}
        </FormAlert>
      )}
      {query.published === "1" && (
        <FormAlert tone="success">Your listing is live. We’ve emailed you a link to it.</FormAlert>
      )}
      {query.inReview === "1" && (
        <FormAlert tone="info">
          Thanks. Our team checks some listings before they go live, usually within one working day.
          We’ll email you when it’s published.
        </FormAlert>
      )}
      {query.saved === "1" && <FormAlert tone="success">Changes saved.</FormAlert>}

      {listings.length === 0 ? (
        <div className="rounded-3xl border border-dashed bg-white p-10 text-center">
          <h2 className="font-display text-xl font-semibold text-navy">No listings yet</h2>
          <p className="mx-auto mt-2 max-w-md text-muted-foreground">
            Flying soon with space to spare? Create a listing so people on your route can find you.
          </p>
          <Link
            href="/dashboard/listings/new"
            className={cn(buttonVariants({ size: "lg" }), "mt-6 rounded-xl")}
          >
            Create your first listing
          </Link>
        </div>
      ) : (
        <>
          {current.length === 0 ? (
            <p className="rounded-2xl border border-dashed bg-white p-6 text-center text-muted-foreground">
              No active listings.{" "}
              <Link
                href="/dashboard/listings/new"
                className="font-medium text-sky-ink hover:underline"
              >
                Create a new one
              </Link>
            </p>
          ) : (
            <ListingList listings={current} free={free} />
          )}
          {past.length > 0 && (
            <section className="space-y-3">
              <h2 className="font-display text-lg font-semibold text-navy">Past and removed</h2>
              <ListingList listings={past} free={free} />
            </section>
          )}
        </>
      )}
    </div>
  );
}

function ListingList({ listings, free }: { listings: MyListing[]; free: boolean }) {
  if (listings.length === 0) return null;
  return (
    <ul className="space-y-4">
      {listings.map((l) => (
        <li key={l.id} className="rounded-2xl border bg-white p-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="font-display flex flex-wrap items-center gap-2 text-lg font-semibold text-navy">
                <span>{l.originCity}</span>
                <ArrowRightIcon className="size-4 text-sky" aria-label="to" />
                <span>{l.destinationCity}</span>
              </p>
              <p className="text-sm text-muted-foreground">
                {l.originCountry} to {l.destinationCountry}
              </p>
            </div>
            <span
              className={cn(
                "rounded-full px-2.5 py-1 text-xs font-semibold",
                STATUS_TONE[l.status],
              )}
            >
              {free && l.status === "pending_payment"
                ? "Not published yet"
                : STATUS_LABELS[l.status]}
            </span>
          </div>
          <dl className="mt-4 grid gap-3 text-sm sm:grid-cols-3">
            <div className="flex items-center gap-2">
              <CalendarIcon className="size-4 text-muted-foreground" aria-hidden="true" />
              <dt className="sr-only">Departure</dt>
              <dd>{formatDate(l.departureDate)}</dd>
            </div>
            <div className="flex items-center gap-2">
              <ScaleIcon className="size-4 text-muted-foreground" aria-hidden="true" />
              <dt className="sr-only">Space</dt>
              <dd>{l.capacityKg} kg</dd>
            </div>
            <div>
              <dt className="sr-only">Price</dt>
              <dd>
                <span className="font-semibold text-navy">
                  {formatMoney(l.pricePerKgMinor, l.currencyCode, l.minorUnits)}
                </span>{" "}
                per kg
              </dd>
            </div>
          </dl>
          <div className="mt-4 border-t pt-4">
            <ListingActions id={l.id} slug={l.slug} status={l.status} free={free} />
          </div>
        </li>
      ))}
    </ul>
  );
}
