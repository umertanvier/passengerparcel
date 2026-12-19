import Link from "next/link";
import { ArrowRightIcon, CalendarCheckIcon, PackageIcon, ScaleIcon } from "lucide-react";
import { ContactMethodIcons } from "@/components/listings/contact-method-icons";
import { SaveListingButton, type SaveState } from "@/components/listings/save-listing-button";
import { SampleBadge } from "@/components/listings/sample-badge";
import { formatDate, formatKg, publicName, timeAgo } from "@/lib/format";
import { formatMoney } from "@/lib/listing-rules";
import type { ParcelRequestCard as Card } from "@/server/parcels/search";

/** A parcel request in search results: what it is, the route, when it's needed by. */
export function ParcelCard({
  request: r,
  now,
  save,
}: {
  request: Card;
  now: Date;
  /** The star button; left out on the viewer's own requests. */
  save?: SaveState;
}) {
  return (
    <article className="group relative flex h-full flex-col overflow-hidden rounded-2xl border border-amber-200/70 bg-linear-to-br from-amber-50/80 via-white to-sky-mist/60 p-5 pt-6 shadow-sm transition before:absolute before:inset-x-0 before:top-0 before:h-1.5 before:bg-linear-to-r before:from-amber-400 before:to-navy focus-within:ring-3 focus-within:ring-amber-300/50 hover:-translate-y-0.5 hover:border-amber-300 hover:shadow-lg motion-reduce:transition-none motion-reduce:hover:translate-y-0">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="flex items-center gap-1.5 text-[11px] font-semibold tracking-[0.14em] text-amber-800 uppercase">
            <PackageIcon className="size-3.5" aria-hidden="true" /> Parcel request
          </p>
          <h3 className="font-display mt-1 text-lg leading-snug font-semibold break-words text-navy">
            <Link
              href={`/parcels/${r.slug}`}
              className="outline-none after:absolute after:inset-0 after:rounded-2xl"
            >
              {r.itemName}
            </Link>
          </h3>
        </div>
        {(r.isDemo || save) && (
          <div className="-mt-1 -mr-1 flex shrink-0 items-center gap-2">
            {r.isDemo && <SampleBadge />}
            {save && <SaveListingButton listingId={r.id} state={save} noun="request" />}
          </div>
        )}
      </div>

      <p className="mt-2 flex flex-wrap items-center gap-x-2 text-sm font-medium text-navy">
        <span>{r.originCity}</span>
        <ArrowRightIcon className="size-3.5 shrink-0 text-amber-600" aria-hidden="true" />
        <span className="sr-only"> to </span>
        <span>{r.destinationCity}</span>
      </p>
      <p className="text-sm text-muted-foreground">
        {r.originCountry} to {r.destinationCountry}
      </p>

      <dl className="mt-4 mb-5 grid grid-cols-2 gap-x-4 gap-y-2 text-sm">
        <div className="col-span-2 flex items-center gap-2">
          <dt>
            <CalendarCheckIcon className="size-4 text-amber-700" aria-hidden="true" />
            <span className="sr-only">Needed by</span>
          </dt>
          <dd className="font-medium text-navy">
            <span aria-hidden="true">Needed by </span>
            {formatDate(r.neededByDate)}
          </dd>
        </div>
        <div className="flex items-center gap-2">
          <dt>
            <ScaleIcon className="size-4 text-amber-700" aria-hidden="true" />
            <span className="sr-only">Weight</span>
          </dt>
          <dd>About {formatKg(r.weightKg)}</dd>
        </div>
      </dl>

      <div className="mt-auto flex items-end justify-between gap-3 rounded-xl border border-amber-100 bg-white/90 px-4 py-3 shadow-xs">
        <div>
          {r.budgetMinor !== null ? (
            <p className="text-xl font-bold text-navy">
              {formatMoney(r.budgetMinor, r.currencyCode, r.minorUnits)}
              <span className="text-sm font-normal text-muted-foreground"> budget</span>
            </p>
          ) : (
            <p className="text-base font-semibold text-navy">Open to offers</p>
          )}
          <p className="text-xs text-muted-foreground">
            {publicName(r.publisherName)}
            {r.publishedAt && <> · posted {timeAgo(r.publishedAt, now)}</>}
          </p>
        </div>
        <ContactMethodIcons methods={r.contactMethods} />
      </div>
    </article>
  );
}
