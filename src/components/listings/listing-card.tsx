import Link from "next/link";
import { ArrowRightIcon, CalendarIcon, PlaneIcon, ScaleIcon } from "lucide-react";
import { ContactMethodIcons } from "@/components/listings/contact-method-icons";
import { SampleBadge } from "@/components/listings/sample-badge";
import { formatDate, formatKg, publicName, timeAgo } from "@/lib/format";
import { formatMoney } from "@/lib/listing-rules";
import type { ListingCard as Card } from "@/server/listings/search";

/** Search result / homepage card. `href` can carry a search reference for click tracking. */
export function ListingCard({
  listing: l,
  href,
  now,
}: {
  listing: Card;
  href?: string;
  now: Date;
}) {
  return (
    <article className="group relative flex h-full flex-col rounded-2xl border bg-white p-5 shadow-xs transition-shadow focus-within:ring-3 focus-within:ring-sky/30 hover:shadow-md">
      <div className="flex items-start justify-between gap-3">
        <h3 className="font-display min-w-0 text-lg leading-snug font-semibold text-navy">
          <Link
            href={href ?? `/listings/${l.slug}`}
            className="outline-none after:absolute after:inset-0 after:rounded-2xl"
          >
            <span className="flex flex-wrap items-center gap-x-2">
              <span>{l.originCity}</span>
              <ArrowRightIcon className="size-4 shrink-0 text-sky" aria-hidden="true" />
              <span className="sr-only"> to </span>
              <span>{l.destinationCity}</span>
            </span>
          </Link>
        </h3>
        {l.isDemo && <SampleBadge />}
      </div>
      <p className="text-sm text-muted-foreground">
        {l.originCountry} to {l.destinationCountry}
      </p>

      <dl className="mt-4 mb-5 grid grid-cols-2 gap-x-4 gap-y-2 text-sm">
        <div className="col-span-2 flex items-center gap-2">
          <dt>
            <CalendarIcon className="size-4 text-muted-foreground" aria-hidden="true" />
            <span className="sr-only">Departs</span>
          </dt>
          <dd className="font-medium text-navy">{formatDate(l.departureDate)}</dd>
        </div>
        <div className="flex items-center gap-2">
          <dt>
            <ScaleIcon className="size-4 text-muted-foreground" aria-hidden="true" />
            <span className="sr-only">Space available</span>
          </dt>
          <dd>{formatKg(l.capacityKg)}</dd>
        </div>
        {l.airlineName && (
          <div className="flex min-w-0 items-center gap-2">
            <dt>
              <PlaneIcon className="size-4 text-muted-foreground" aria-hidden="true" />
              <span className="sr-only">Airline</span>
            </dt>
            <dd className="truncate">{l.airlineName}</dd>
          </div>
        )}
      </dl>

      <div className="mt-auto flex items-end justify-between gap-3 border-t pt-4">
        <div>
          <p className="text-xl font-bold text-navy">
            {formatMoney(l.pricePerKgMinor, l.currencyCode, l.minorUnits)}
            <span className="text-sm font-normal text-muted-foreground"> per kg</span>
          </p>
          <p className="text-xs text-muted-foreground">
            {publicName(l.publisherName)}
            {l.publishedAt && <> · posted {timeAgo(l.publishedAt, now)}</>}
          </p>
        </div>
        <ContactMethodIcons methods={l.contactMethods} />
      </div>
    </article>
  );
}
