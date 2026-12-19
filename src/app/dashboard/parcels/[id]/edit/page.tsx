import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { io } from "next/cache";
import { PageSkeleton } from "@/components/dashboard/page-skeleton";
import { FormAlert } from "@/components/forms/form-field";
import { ParcelRequestForm } from "@/components/parcels/parcel-request-form";
import { getDb } from "@/db";
import { EDITABLE_STATUSES, addDays, earliestAllowedDate } from "@/lib/listing-rules";
import { PARCEL_LIMITS } from "@/lib/validation/parcel-request";
import { requireUser } from "@/server/auth";
import { getListingDeps } from "@/server/listings";
import { getEnabledCountries, getEnabledCurrencies } from "@/server/listings/service";
import { getParcelRequestForEdit } from "@/server/parcels/service";

export const metadata: Metadata = { title: "Edit parcel request" };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default function EditParcelRequestPage(props: PageProps<"/dashboard/parcels/[id]/edit">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <EditParcelRequest params={props.params} />
    </Suspense>
  );
}

async function EditParcelRequest({
  params,
}: Pick<PageProps<"/dashboard/parcels/[id]/edit">, "params">) {
  const { id } = await params;
  const user = await requireUser(`/dashboard/parcels/${id}/edit`);
  if (!UUID.test(id)) notFound();
  await io(); // the allowed dates depend on today
  const db = getDb();
  const [request, countries, currencies] = await Promise.all([
    getParcelRequestForEdit(getListingDeps(), user.id, id),
    getEnabledCountries(db),
    getEnabledCurrencies(db),
  ]);
  if (!request) notFound();
  const earliest = earliestAllowedDate(new Date());

  return (
    <div className="space-y-8">
      <div>
        <Link
          href="/dashboard/parcels"
          className="text-sm font-medium text-sky-ink hover:underline"
        >
          ← My parcel requests
        </Link>
        <h1 className="mt-2 text-3xl font-bold text-navy">Edit parcel request</h1>
        <p className="mt-1 text-muted-foreground">
          Change anything you need. You’ll confirm the declarations again when you save.
        </p>
      </div>
      {EDITABLE_STATUSES.includes(request.status) ? (
        <ParcelRequestForm
          mode="edit"
          requestId={request.id}
          countries={countries}
          currencies={currencies}
          earliestDate={earliest}
          latestDate={addDays(earliest, PARCEL_LIMITS.maxDaysAhead)}
          initial={request.values}
          initialCities={request.cities}
        />
      ) : (
        <FormAlert tone="info">This request has ended, so it can no longer be edited.</FormAlert>
      )}
    </div>
  );
}
