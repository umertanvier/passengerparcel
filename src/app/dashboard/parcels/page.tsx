import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { io } from "next/cache";
import { PackageIcon, PackagePlusIcon } from "lucide-react";
import { ListingStatusBadge } from "@/components/admin/ui";
import { PageSkeleton } from "@/components/dashboard/page-skeleton";
import { FormAlert } from "@/components/forms/form-field";
import { ParcelRequestActions } from "@/components/parcels/parcel-request-actions";
import { buttonVariants } from "@/components/ui/button";
import { getDb } from "@/db";
import { formatDate, formatKg } from "@/lib/format";
import { formatMoney } from "@/lib/listing-rules";
import { cn } from "@/lib/utils";
import { requireUser } from "@/server/auth";
import { getMyParcelRequests } from "@/server/parcels/service";

export const metadata: Metadata = { title: "My parcel requests" };

export default function MyParcelRequestsPage(props: PageProps<"/dashboard/parcels">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <MyParcelRequests searchParams={props.searchParams} />
    </Suspense>
  );
}

async function MyParcelRequests({
  searchParams,
}: Pick<PageProps<"/dashboard/parcels">, "searchParams">) {
  const user = await requireUser("/dashboard/parcels");
  const query = await searchParams;
  await io(); // whether a request has ended depends on today's date
  const requests = await getMyParcelRequests(getDb(), user.id, new Date());

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold text-navy">My parcel requests</h1>
          <p className="mt-1 text-muted-foreground">
            Things you need carried. Requests are free, and travellers on your route can contact
            you.
          </p>
        </div>
        <Link
          href="/dashboard/parcels/new"
          className={cn(buttonVariants({ size: "lg" }), "h-11 gap-2 rounded-xl")}
        >
          <PackagePlusIcon className="size-4" aria-hidden="true" /> New request
        </Link>
      </div>

      {query.held === "1" && (
        <FormAlert tone="info">
          Thanks. Our team is checking your request before it goes live. It shows as “In review”
          below until then.
        </FormAlert>
      )}

      {requests.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-amber-200 bg-linear-to-br from-amber-50/70 via-white to-sky-mist p-10 text-center">
          <div className="mx-auto flex size-16 items-center justify-center rounded-2xl bg-white shadow-sm ring-1 ring-amber-200">
            <PackageIcon className="size-7 text-amber-600" aria-hidden="true" />
          </div>
          <h2 className="font-display mt-4 text-xl font-semibold text-navy">
            No parcel requests yet
          </h2>
          <p className="mx-auto mt-2 max-w-md text-muted-foreground">
            Need something taken to another country? Describe it, and travellers flying that way can
            get in touch.
          </p>
          <Link
            href="/dashboard/parcels/new"
            className={cn(buttonVariants({ size: "lg" }), "mt-6 rounded-xl")}
          >
            Post a parcel request, free
          </Link>
        </div>
      ) : (
        <ul className="space-y-4">
          {requests.map((r) => (
            <li key={r.id} className="space-y-3 rounded-2xl border bg-white p-5 shadow-xs">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="font-display text-lg font-semibold break-words text-navy">
                    {r.itemName}
                  </p>
                  <p className="text-sm text-muted-foreground">
                    {r.originCity}, {r.originCountry} → {r.destinationCity}, {r.destinationCountry}
                  </p>
                  <p className="mt-1 text-sm text-navy">
                    Needed by {formatDate(r.neededByDate)} · about {formatKg(r.weightKg)}
                    {r.budgetMinor !== null && (
                      <> · budget {formatMoney(r.budgetMinor, r.currencyCode, r.minorUnits)}</>
                    )}
                  </p>
                </div>
                <ListingStatusBadge status={r.status} />
              </div>
              <ParcelRequestActions id={r.id} slug={r.slug} status={r.status} />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
