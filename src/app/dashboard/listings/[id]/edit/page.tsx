import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { io } from "next/cache";
import { PageSkeleton } from "@/components/dashboard/page-skeleton";
import { FormAlert } from "@/components/forms/form-field";
import { ListingForm } from "@/components/listings/listing-form";
import { getDb } from "@/db";
import { EDITABLE_STATUSES, FULLY_EDITABLE_STATUSES } from "@/lib/listing-rules";
import { requireUser } from "@/server/auth";
import { listVerifiedPhones } from "@/server/phone/service";
import { isPhoneVerificationAvailable } from "@/server/phone";
import { getListingDeps } from "@/server/listings";
import {
  getEnabledCountries,
  getEnabledCurrencies,
  getListingForEdit,
} from "@/server/listings/service";
import { getActiveFeeConfig } from "@/server/payments/fee-config";
import { getFreeListingsUntil } from "@/server/payments";
import { formatFreeUntil } from "@/lib/launch-offer";

export const metadata: Metadata = { title: "Edit listing" };

export default function EditListingPage(props: PageProps<"/dashboard/listings/[id]/edit">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <EditListing params={props.params} />
    </Suspense>
  );
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function EditListing({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await requireUser(`/dashboard/listings/${encodeURIComponent(id)}/edit`);
  if (!UUID.test(id)) notFound();

  const deps = getListingDeps();
  const listing = await getListingForEdit(deps, user.id, id);
  if (!listing) notFound();

  const db = getDb();
  await io(); // the fee rules in force depend on the current time
  const freeUntil = getFreeListingsUntil();
  const [countries, allCurrencies, feeConfig, phones] = await Promise.all([
    getEnabledCountries(db),
    getEnabledCurrencies(db),
    getActiveFeeConfig(db),
    listVerifiedPhones(getListingDeps(), user.id),
  ]);
  // While listings are free, any currency. Otherwise currencies a fee can be
  // paid in, plus the listing's own.
  const currencies =
    feeConfig && !freeUntil
      ? allCurrencies.filter(
          (c) => feeConfig.currencyRules[c.code] || c.code === listing.values.currencyCode,
        )
      : allCurrencies;
  // Keep the listing's own countries selectable even if they were disabled since.
  for (const code of [listing.values.originCountry, listing.values.destinationCountry]) {
    if (!countries.some((c) => c.code === code)) {
      countries.push({
        code,
        name: new Intl.DisplayNames(["en"], { type: "region" }).of(code) ?? code,
      });
    }
  }

  const editable = EDITABLE_STATUSES.includes(listing.status);

  return (
    <div className="space-y-8">
      <div>
        <Link
          href="/dashboard/listings"
          className="text-sm font-medium text-sky-ink hover:underline"
        >
          ← My listings
        </Link>
        <h1 className="mt-2 text-3xl font-bold text-navy">Edit listing</h1>
      </div>
      {editable ? (
        <ListingForm
          mode="edit"
          listingId={id}
          countries={countries}
          currencies={currencies}
          freeUntilLabel={freeUntil && formatFreeUntil(freeUntil)}
          initial={listing.values}
          initialCities={{
            origin: { id: listing.values.originCityId as number, name: listing.cityNames.origin },
            destination: {
              id: listing.values.destinationCityId as number,
              name: listing.cityNames.destination,
            },
          }}
          coreLocked={!FULLY_EDITABLE_STATUSES.includes(listing.status)}
          feeConfig={feeConfig}
          verifiedPhones={phones.map((p) => p.e164)}
          phoneVerificationAvailable={isPhoneVerificationAvailable()}
        />
      ) : (
        <FormAlert tone="info">This listing has ended and can no longer be edited.</FormAlert>
      )}
    </div>
  );
}
