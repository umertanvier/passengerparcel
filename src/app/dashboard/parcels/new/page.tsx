import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { io } from "next/cache";
import { PageSkeleton } from "@/components/dashboard/page-skeleton";
import { FormAlert } from "@/components/forms/form-field";
import { ParcelRequestForm } from "@/components/parcels/parcel-request-form";
import { getDb } from "@/db";
import { addDays, earliestAllowedDate } from "@/lib/listing-rules";
import { PARCEL_LIMITS } from "@/lib/validation/parcel-request";
import { requireUser } from "@/server/auth";
import { getEnabledCountries, getEnabledCurrencies } from "@/server/listings/service";

export const metadata: Metadata = { title: "New parcel request" };

export default function NewParcelRequestPage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <NewParcelRequest />
    </Suspense>
  );
}

async function NewParcelRequest() {
  const user = await requireUser("/dashboard/parcels/new");
  await io(); // the allowed dates depend on today
  const db = getDb();
  const [countries, currencies] = await Promise.all([
    getEnabledCountries(db),
    getEnabledCurrencies(db),
  ]);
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
        <h1 className="mt-2 text-3xl font-bold text-navy">Post a parcel request</h1>
        <p className="mt-1 text-muted-foreground">
          Describe what you need carried. Travellers on your route can contact you. It’s free.
        </p>
      </div>
      {!user.emailVerified && (
        <FormAlert tone="info">
          Confirm your email address before posting. Check your inbox for the link we sent.
        </FormAlert>
      )}
      {countries.length < 2 ? (
        <FormAlert tone="info">
          Requests aren’t open on any routes yet. We’re reviewing local rules country by country.
          Please check back soon.
        </FormAlert>
      ) : (
        <ParcelRequestForm
          mode="create"
          countries={countries}
          currencies={currencies}
          earliestDate={earliest}
          latestDate={addDays(earliest, PARCEL_LIMITS.maxDaysAhead)}
        />
      )}
    </div>
  );
}
