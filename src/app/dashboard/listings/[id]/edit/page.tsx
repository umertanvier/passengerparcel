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
import { getActiveTrial } from "@/server/payments/pricing-settings";
import { isSupportedCurrency } from "@/lib/currency";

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
  const [trial, countries, allCurrencies, feeConfig, phones] = await Promise.all([
    getActiveTrial(db),
    getEnabledCountries(db),
    getEnabledCurrencies(db),
    getActiveFeeConfig(db),
    listVerifiedPhones(getListingDeps(), user.id),
  ]);
  const coreLocked = !FULLY_EDITABLE_STATUSES.includes(listing.status);
  const own = listing.values.currencyCode;
  const currencies =
    feeConfig && !trial
      ? allCurrencies.filter((c) => feeConfig.currencyRules[c.code] || c.code === own)
      : allCurrencies;
  // Listings from before we settled on USD and CAD are never converted. A live
  // one keeps its currency; an unpublished one has to be priced again.
  const oldCurrency = isSupportedCurrency(own) ? null : own;
  if (oldCurrency && coreLocked) {
    currencies.push({
      code: own,
      name: new Intl.DisplayNames(["en"], { type: "currency" }).of(own) ?? own,
      minorUnits: listing.minorUnits,
    });
  }
  const initial =
    oldCurrency && !coreLocked
      ? { ...listing.values, currencyCode: currencies[0]?.code ?? "USD", pricePerKg: "" }
      : listing.values;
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
      {editable && oldCurrency && !coreLocked && (
        <FormAlert tone="info">
          This listing was priced at {listing.values.pricePerKg} {oldCurrency} per kg. New listings
          use US or Canadian dollars, and we don’t convert prices for you. Please enter your price
          per kg again in one of them.
        </FormAlert>
      )}
      {editable ? (
        <ListingForm
          mode="edit"
          listingId={id}
          countries={countries}
          currencies={currencies}
          freeUntilLabel={trial && trial.endLabel}
          initial={initial}
          initialCities={{
            origin: { id: listing.values.originCityId as number, name: listing.cityNames.origin },
            destination: {
              id: listing.values.destinationCityId as number,
              name: listing.cityNames.destination,
            },
          }}
          coreLocked={coreLocked}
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
