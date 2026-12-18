import Link from "next/link";
import { ArrowRightIcon, PlaneIcon } from "lucide-react";
import type { RouteSummary } from "@/server/routes/service";

/** A route as a boarding pass. The whole card is one link. */
export function RouteTicket({
  route,
}: {
  route: Pick<RouteSummary, "from" | "to" | "path" | "live">;
}) {
  const { from, to, live } = route;
  return (
    <article className="group relative flex h-full flex-col overflow-hidden rounded-3xl border border-sky/25 bg-white shadow-sm transition duration-300 focus-within:ring-3 focus-within:ring-sky/30 hover:-translate-y-1 hover:border-sky/60 hover:shadow-xl hover:shadow-sky/10 motion-reduce:transition-none motion-reduce:hover:translate-y-0">
      <div className="relative flex-1 bg-linear-to-br from-sky-mist via-white to-white px-5 pt-5 pb-6">
        <div className="flex items-center justify-between gap-3">
          <p className="text-[0.7rem] font-semibold tracking-[0.2em] text-sky-ink uppercase">
            Route
          </p>
          {live > 0 ? (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-medium text-emerald-800">
              <span className="relative flex size-2">
                <span className="absolute inline-flex size-full animate-ping rounded-full bg-emerald-500/60 motion-reduce:animate-none" />
                <span className="relative inline-flex size-2 rounded-full bg-emerald-600" />
              </span>
              {live} live
            </span>
          ) : (
            <span className="rounded-full bg-muted px-2.5 py-1 text-xs font-medium text-muted-foreground">
              Travel guide
            </span>
          )}
        </div>
        <div className="mt-4 grid grid-cols-[auto_1fr_auto] items-center gap-3">
          <p className="font-heading text-3xl font-extrabold tracking-tight text-navy">
            {from.code}
          </p>
          <div className="relative h-6" aria-hidden="true">
            <div className="absolute inset-x-0 top-1/2 border-t-2 border-dashed border-sky/40" />
            <PlaneIcon className="absolute top-1/2 left-0 size-5 -translate-y-1/2 rotate-45 fill-sky text-sky transition-[left] duration-700 ease-out group-focus-within:left-[calc(100%-1.25rem)] group-hover:left-[calc(100%-1.25rem)] motion-reduce:transition-none" />
          </div>
          <p className="font-heading text-3xl font-extrabold tracking-tight text-navy">{to.code}</p>
        </div>
        <div className="mt-1 flex justify-between gap-3 text-sm text-muted-foreground">
          <span>{from.name}</span>
          <span className="text-right">{to.name}</span>
        </div>
      </div>
      <div className="relative border-t-2 border-dashed border-sky/25 px-5 py-4">
        <span
          aria-hidden="true"
          className="absolute -top-3 -left-3 size-6 rounded-full border border-sky/25 bg-[var(--ticket-notch,white)]"
        />
        <span
          aria-hidden="true"
          className="absolute -top-3 -right-3 size-6 rounded-full border border-sky/25 bg-[var(--ticket-notch,white)]"
        />
        <h3 className="flex items-center justify-between gap-3 font-semibold text-navy">
          <Link
            href={route.path}
            className="outline-none after:absolute after:inset-0 after:rounded-3xl"
          >
            {from.name} to {to.name}
          </Link>
          <ArrowRightIcon
            className="size-4 shrink-0 text-sky-ink transition-transform group-hover:translate-x-1 motion-reduce:transition-none"
            aria-hidden="true"
          />
        </h3>
        <p className="mt-0.5 text-xs text-muted-foreground">
          {live > 0
            ? `${live} upcoming ${live === 1 ? "trip" : "trips"} with spare luggage space`
            : "Guidance, alerts and the next trips"}
        </p>
      </div>
    </article>
  );
}
