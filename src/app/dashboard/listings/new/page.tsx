import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { io } from "next/cache";
import { PageSkeleton } from "@/components/dashboard/page-skeleton";
import { FormAlert } from "@/components/forms/form-field";
import { ListingForm } from "@/components/listings/listing-form";
import { getDb } from "@/db";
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

export const metadata: Metadata = { title: "New listing" };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default function NewListingPage(props: PageProps<"/dashboard/listings/new">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <NewListing searchParams={props.searchParams} />
    </Suspense>
  );
}

async function NewListing({
  searchParams,
}: Pick<PageProps<"/dashboard/listings/new">, "searchParams">) {
  const user = await requireUser("/dashboard/listings/new");
  const query = await searchParams;
  await io(); // the fee rules in force depend on the current time
  const freeUntil = getFreeListingsUntil();
  const db = getDb();
  const [countries, allCurrencies, feeConfig, phones] = await Promise.all([
    getEnabledCountries(db),
    getEnabledCurrencies(db),
    getActiveFeeConfig(db),
    listVerifiedPhones(getListingDeps(), user.id),
  ]);
  // While listings are free, any currency can be used (there's no fee to
  // pay). Otherwise only offer currencies a listing fee can be paid in.
  const currencies =
    feeConfig && !freeUntil
      ? allCurrencies.filter((c) => feeConfig.currencyRules[c.code])
      : allCurrencies;

  // "Post again": start from a past listing, with new dates (PLAN.md decision 3b).
  const copyId = typeof query.copy === "string" && UUID.test(query.copy) ? query.copy : null;
  const source = copyId ? await getListingForEdit(getListingDeps(), user.id, copyId) : null;
  const initial = source
    ? {
        ...source.values,
        departureDate: "",
        departureTime: "",
        arrivalDate: "",
        enquiryDeadline: "",
        currencyCode: currencies.some((c) => c.code === source.values.currencyCode)
          ? source.values.currencyCode
          : (currencies[0]?.code ?? source.values.currencyCode),
      }
    : undefined;

  return (
    <div className="space-y-8">
      <div>
        <Link
          href="/dashboard/listings"
          className="text-sm font-medium text-sky-ink hover:underline"
        >
          ← My listings
        </Link>
        <h1 className="mt-2 text-3xl font-bold text-navy">
          {source ? "Post a new trip" : "List your spare luggage space"}
        </h1>
        <p className="mt-1 text-muted-foreground">
          {source
            ? "We’ve copied your previous listing. Add the new dates and check the details."
            : "Tell people where you’re flying and how much space you have."}
        </p>
      </div>
      {countries.length < 2 ? (
        <FormAlert tone="info">
          Listings aren’t open on any routes yet. We’re reviewing local rules country by country.
          Please check back soon.
        </FormAlert>
      ) : !feeConfig || currencies.length === 0 ? (
        <FormAlert tone="info">
          Publishing isn’t open yet because payments are still being set up. Please check back soon.
        </FormAlert>
      ) : (
        <ListingForm
          mode="create"
          countries={countries}
          currencies={currencies}
          freeUntilLabel={freeUntil && formatFreeUntil(freeUntil)}
          feeConfig={feeConfig}
          verifiedPhones={phones.map((p) => p.e164)}
          phoneVerificationAvailable={isPhoneVerificationAvailable()}
          initial={initial}
          initialCities={
            source
              ? {
                  origin: {
                    id: source.values.originCityId as number,
                    name: source.cityNames.origin,
                  },
                  destination: {
                    id: source.values.destinationCityId as number,
                    name: source.cityNames.destination,
                  },
                }
              : undefined
          }
        />
      )}
    </div>
  );
}
