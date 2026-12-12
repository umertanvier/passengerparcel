import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { io } from "next/cache";
import { ArrowRightIcon } from "lucide-react";
import { PageSkeleton } from "@/components/dashboard/page-skeleton";
import { FormAlert } from "@/components/forms/form-field";
import { FeeBreakdown, FreeFeeBreakdown } from "@/components/payments/fee-breakdown";
import { PayButton } from "@/components/payments/pay-button";
import { getDb } from "@/db";
import { formatFreeUntil } from "@/lib/launch-offer";
import { formatMoney } from "@/lib/listing-rules";
import { requireUser } from "@/server/auth";
import { getFreeListingsUntil, getPaymentProvider } from "@/server/payments";
import { getCheckoutPreview, type CheckoutPreview } from "@/server/payments/service";
import { brand } from "@/config/brand.config";

export const metadata: Metadata = { title: "Publish listing", robots: { index: false } };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default function PayPage(props: PageProps<"/dashboard/listings/[id]/pay">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Pay params={props.params} searchParams={props.searchParams} />
    </Suspense>
  );
}

async function Pay({
  params,
  searchParams,
}: Pick<PageProps<"/dashboard/listings/[id]/pay">, "params" | "searchParams">) {
  const [{ id }, query] = await Promise.all([params, searchParams]);
  const user = await requireUser(`/dashboard/listings/${encodeURIComponent(id)}/pay`);
  if (!UUID.test(id)) notFound();
  await io(); // depends on the current time
  const freeUntil = getFreeListingsUntil();
  const provider = getPaymentProvider();
  const preview = await getCheckoutPreview(getDb(), user.id, id, undefined, provider, {
    free: Boolean(freeUntil),
  });
  if (!preview) notFound();
  if (preview.status === "published" || preview.status === "pending_moderation") {
    redirect("/dashboard/listings");
  }
  const quote = preview.quote?.available ? preview.quote : null;
  const blocker =
    preview.blocker ??
    (provider || freeUntil ? null : "Payments aren’t open yet. Please try again later.");

  if (freeUntil) {
    return (
      <div className="mx-auto max-w-2xl space-y-6">
        <div>
          <Link
            href="/dashboard/listings"
            className="text-sm font-medium text-sky-ink hover:underline"
          >
            ← My listings
          </Link>
          <h1 className="mt-2 text-3xl font-bold text-navy">Publish your listing</h1>
          <p className="mt-1 text-muted-foreground">
            Most listings go live straight away. Some are checked by our team first, usually within
            one working day.
          </p>
        </div>

        <section className="rounded-2xl border bg-white p-5 sm:p-6">
          <ListingSummary preview={preview} />
          <FreeFeeBreakdown
            className="mt-5 border-t pt-5"
            capacityKg={preview.capacityKg}
            pricePerKgMinor={preview.pricePerKgMinor}
            currencyCode={preview.currencyCode}
            minorUnits={preview.minorUnits}
            usualFeeMinor={quote?.feeMinor}
          />
          <div className="mt-5 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-emerald-950">
            <p className="font-semibold">Listings are free during our launch</p>
            <p className="mt-1 text-sm">
              Publishing is free until {formatFreeUntil(freeUntil)}. You won’t be asked for any
              payment details. Click “Publish free” below and your listing goes live.
            </p>
          </div>
        </section>

        {blocker ? (
          <FormAlert tone="info">{blocker}</FormAlert>
        ) : (
          <section className="space-y-4">
            <PayButton listingId={preview.listingId} label="Publish free" free />
            <ul className="list-disc space-y-1.5 pl-5 text-sm text-muted-foreground">
              <li>
                Your listing stays up until its departure date. {brand.name} only lists trips and
                doesn’t take part in your arrangements.
              </li>
              <li>
                You can fix details later, but the route, date, space and price can’t change once
                it’s published. A new trip needs a new listing.
              </li>
            </ul>
          </section>
        )}
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div>
        <Link
          href="/dashboard/listings"
          className="text-sm font-medium text-sky-ink hover:underline"
        >
          ← My listings
        </Link>
        <h1 className="mt-2 text-3xl font-bold text-navy">Pay and publish</h1>
        <p className="mt-1 text-muted-foreground">
          Most listings go live as soon as the fee is paid. Some are checked by our team first,
          usually within one working day.
        </p>
      </div>

      {query.cancelled === "1" && !blocker && (
        <FormAlert tone="info">Payment cancelled. You haven’t been charged.</FormAlert>
      )}
      {preview.status === "payment_failed" && !blocker && (
        <FormAlert>
          The last payment didn’t go through. You haven’t been charged. Please try again.
        </FormAlert>
      )}

      <section className="rounded-2xl border bg-white p-5 sm:p-6">
        <ListingSummary preview={preview} />

        {quote && (
          <FeeBreakdown
            className="mt-5 border-t pt-5"
            quote={quote}
            capacityKg={preview.capacityKg}
            pricePerKgMinor={preview.pricePerKgMinor}
            minorUnits={preview.minorUnits}
            totalLabel="You pay"
          />
        )}
      </section>

      {blocker ? (
        <FormAlert tone="info">{blocker}</FormAlert>
      ) : (
        quote && (
          <section className="space-y-4">
            <PayButton
              listingId={preview.listingId}
              label={`Pay ${formatMoney(quote.feeMinor, quote.currencyCode, preview.minorUnits)} and publish`}
            />
            <ul className="list-disc space-y-1.5 pl-5 text-sm text-muted-foreground">
              <li>
                This is a one-off fee for publishing your listing until its departure date. It isn’t
                a payment for carrying anything, and {brand.name} doesn’t take part in your
                arrangements.
              </li>
              <li>
                You can fix details later, but the route, date, space and price can’t change once
                you’ve paid. A new trip needs a new listing.
              </li>
              <li>
                Refunds: if we remove your listing in review before it goes live, you get a full
                refund. Listings you remove yourself, or that break our rules, aren’t refunded.{" "}
                <span className="italic">(Draft policy, pending legal review.)</span>
              </li>
              <li>
                {provider?.name === "paypal"
                  ? "You’ll pay on PayPal’s secure page, with your PayPal account or a debit or credit card. We never see your card or PayPal details."
                  : "Development mode: you’ll go to a test checkout. No money moves."}
              </li>
            </ul>
          </section>
        )
      )}
    </div>
  );
}

function ListingSummary({ preview }: { preview: CheckoutPreview }) {
  return (
    <>
      <p className="font-display flex flex-wrap items-center gap-2 text-lg font-semibold text-navy">
        {preview.title
          .split(" · ")[0]
          .split(" → ")
          .map((part, i) => (
            <span key={part + i} className="flex items-center gap-2">
              {i > 0 && <ArrowRightIcon className="size-4 text-sky" aria-label="to" />}
              {part}
            </span>
          ))}
      </p>
      <p className="text-sm text-muted-foreground">
        {preview.title.split(" · ")[1]} · {preview.capacityKg} kg at{" "}
        {formatMoney(preview.pricePerKgMinor, preview.currencyCode, preview.minorUnits)} per kg
      </p>
    </>
  );
}
