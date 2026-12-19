import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { io } from "next/cache";
import { CompassIcon, StarIcon } from "lucide-react";
import { ListingCard } from "@/components/listings/listing-card";
import { ParcelCard } from "@/components/parcels/parcel-card";
import { PageSkeleton } from "@/components/dashboard/page-skeleton";
import { buttonVariants } from "@/components/ui/button";
import { getDb } from "@/db";
import { env } from "@/env";
import { cn } from "@/lib/utils";
import { requireUser } from "@/server/auth";
import { getSavedListings, type SavedListingCard } from "@/server/listings/search";
import { getSavedParcelRequests } from "@/server/parcels/search";

export const metadata: Metadata = { title: "Saved listings" };

export default function SavedListingsPage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <SavedListings />
    </Suspense>
  );
}

async function SavedListings() {
  const user = await requireUser("/dashboard/saved");
  await io(); // whether a trip has departed depends on today's date
  const now = new Date();
  const options = { now, includeDemo: env.APP_ENV !== "production" };
  const [saved, savedRequests] = await Promise.all([
    getSavedListings(getDb(), user.id, options),
    getSavedParcelRequests(getDb(), user.id, options),
  ]);
  const available = saved.filter((l) => l.available);
  const ended = saved.filter((l) => !l.available);

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold text-navy">Saved listings</h1>
          <p className="mt-1 text-muted-foreground">
            Trips you’ve starred to come back to. Tap the star again to remove one.
          </p>
        </div>
        {saved.length > 0 && (
          <p className="inline-flex items-center gap-2 rounded-full bg-amber-50 px-3.5 py-1.5 text-sm font-medium text-amber-900 ring-1 ring-amber-200">
            <StarIcon className="size-4 fill-amber-400 text-amber-500" aria-hidden="true" />
            {available.length} {available.length === 1 ? "trip" : "trips"} available
          </p>
        )}
      </div>

      {saved.length === 0 ? (
        <div className="relative overflow-hidden rounded-3xl border border-dashed border-amber-200 bg-linear-to-br from-amber-50/70 via-white to-sky-mist p-10 text-center">
          <div className="relative mx-auto flex size-16 items-center justify-center rounded-2xl bg-white shadow-sm ring-1 ring-amber-200">
            <StarIcon className="size-7 fill-amber-300 text-amber-500" aria-hidden="true" />
          </div>
          <h2 className="font-display mt-4 text-xl font-semibold text-navy">
            No saved listings yet
          </h2>
          <p className="mx-auto mt-2 max-w-md text-muted-foreground">
            See a trip you like? Tap the star on any listing and it’ll wait for you here while you
            decide.
          </p>
          <Link href="/explore" className={cn(buttonVariants({ size: "lg" }), "mt-6 rounded-xl")}>
            <CompassIcon className="size-4" aria-hidden="true" /> Explore listings
          </Link>
        </div>
      ) : (
        <>
          {available.length > 0 && <Grid listings={available} now={now} />}
          {ended.length > 0 && (
            <section aria-labelledby="saved-ended" className="space-y-4">
              <div>
                <h2 id="saved-ended" className="font-display text-lg font-semibold text-navy">
                  No longer available
                </h2>
                <p className="text-sm text-muted-foreground">
                  These trips have departed or been paused by the traveller.
                </p>
              </div>
              <Grid listings={ended} now={now} muted />
            </section>
          )}
        </>
      )}

      {savedRequests.length > 0 && (
        <section aria-labelledby="saved-requests" className="space-y-4 border-t pt-8">
          <div>
            <h2 id="saved-requests" className="font-display text-lg font-semibold text-navy">
              Saved parcel requests
            </h2>
            <p className="text-sm text-muted-foreground">
              Requests you’ve starred. Faded ones have ended or been paused by the sender.
            </p>
          </div>
          <ul className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
            {savedRequests.map((r) => (
              <li
                key={r.id}
                className={cn(!r.available && "opacity-60 grayscale-[40%] hover:opacity-90")}
              >
                <ParcelCard request={r} now={now} save={{ signedIn: true, saved: true }} />
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

function Grid({
  listings,
  now,
  muted = false,
}: {
  listings: SavedListingCard[];
  now: Date;
  muted?: boolean;
}) {
  return (
    <ul className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
      {listings.map((l) => (
        <li key={l.id} className={cn(muted && "opacity-60 grayscale-[40%] hover:opacity-90")}>
          <ListingCard listing={l} now={now} save={{ signedIn: true, saved: true }} />
        </li>
      ))}
    </ul>
  );
}
