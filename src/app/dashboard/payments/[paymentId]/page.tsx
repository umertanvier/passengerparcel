import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { after } from "next/server";
import { CheckCircle2Icon, LoaderIcon } from "lucide-react";
import { PageSkeleton } from "@/components/dashboard/page-skeleton";
import { FormAlert } from "@/components/forms/form-field";
import { AutoRefresh } from "@/components/payments/auto-refresh";
import { FeeBreakdown } from "@/components/payments/fee-breakdown";
import { PaymentStatusBadge } from "@/components/payments/payment-status";
import { buttonVariants } from "@/components/ui/button";
import { getDb } from "@/db";
import { cn } from "@/lib/utils";
import { requireUser } from "@/server/auth";
import { getPaymentProvider } from "@/server/payments";
import { notifyAfterSettlement } from "@/server/payments/notify";
import { getUserPayment, reconcilePayment } from "@/server/payments/service";

export const metadata: Metadata = { title: "Payment", robots: { index: false } };

export default function PaymentPage(props: PageProps<"/dashboard/payments/[paymentId]">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Payment params={props.params} />
    </Suspense>
  );
}

const dateTime = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "long",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "UTC",
  timeZoneName: "short",
});

async function Payment({ params }: Pick<PageProps<"/dashboard/payments/[paymentId]">, "params">) {
  const { paymentId } = await params;
  const user = await requireUser(`/dashboard/payments/${encodeURIComponent(paymentId)}`);
  const db = getDb();
  let p = await getUserPayment(db, user.id, paymentId);
  if (!p) notFound();

  // Back from checkout before the webhook arrived: ask the provider directly.
  if (p.status === "pending") {
    const provider = getPaymentProvider();
    const settled = provider ? await reconcilePayment({ db, provider }, p.id) : null;
    if (settled) {
      after(() => notifyAfterSettlement(db, settled));
      p = (await getUserPayment(db, user.id, paymentId))!;
    }
  }

  const breakdown = p.breakdown.available ? p.breakdown : null;

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div>
        <Link
          href="/dashboard/payments"
          className="text-sm font-medium text-sky-ink hover:underline"
        >
          ← Payments
        </Link>
        <h1 className="mt-2 text-3xl font-bold text-navy">
          {p.status === "succeeded" ? "Receipt" : "Payment"}
        </h1>
      </div>

      {p.status === "succeeded" && p.listingStatus === "pending_moderation" && (
        <div className="rounded-2xl border border-sky/30 bg-sky-mist p-5 text-navy">
          <p className="font-medium">Payment received. Your listing is being reviewed.</p>
          <p className="mt-1 text-sm">
            We check some listings before they go live, usually within one working day. We’ll email
            you when it’s published. If we can’t publish it, you get a full refund.
          </p>
        </div>
      )}
      {p.status === "succeeded" && p.listingSlug && p.listingStatus === "published" && (
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-emerald-200 bg-emerald-50 p-5">
          <p className="flex items-center gap-2 font-medium text-emerald-950">
            <CheckCircle2Icon className="size-5" aria-hidden="true" /> Payment received. Your
            listing is live.
          </p>
          <Link
            href={`/listings/${p.listingSlug}`}
            className={cn(buttonVariants({ size: "sm" }), "rounded-lg")}
          >
            View listing
          </Link>
        </div>
      )}
      {p.status === "pending" && (
        <div role="status" className="space-y-2 rounded-2xl border bg-white p-5">
          <p className="flex items-center gap-2 font-medium text-navy">
            <LoaderIcon className="size-4 animate-spin" aria-hidden="true" /> Confirming your
            payment…
          </p>
          <AutoRefresh />
        </div>
      )}
      {p.status === "failed" && p.listingId && (
        <FormAlert>
          This payment didn’t go through, and you haven’t been charged.{" "}
          <Link href={`/dashboard/listings/${p.listingId}/pay`} className="font-semibold underline">
            Try again
          </Link>
        </FormAlert>
      )}
      {p.status === "cancelled" && (
        <FormAlert tone="info">This checkout wasn’t completed. You haven’t been charged.</FormAlert>
      )}

      <section className="space-y-5 rounded-2xl border bg-white p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="font-medium text-navy">{p.description}</p>
            <p className="text-sm text-muted-foreground">
              {p.paidAt
                ? `Paid ${dateTime.format(p.paidAt)}`
                : `Started ${dateTime.format(p.createdAt)}`}
            </p>
          </div>
          <PaymentStatusBadge status={p.status} />
        </div>
        {breakdown && (
          <FeeBreakdown
            quote={breakdown}
            capacityKg={p.breakdown.capacityKg}
            pricePerKgMinor={p.breakdown.pricePerKgMinor}
            minorUnits={p.minorUnits}
            totalLabel={p.status === "succeeded" ? "Paid" : "Amount"}
          />
        )}
        <dl className="grid gap-2 border-t pt-4 text-sm sm:grid-cols-2">
          <div>
            <dt className="text-muted-foreground">Payment reference</dt>
            <dd className="font-mono text-xs break-all">{p.id}</dd>
          </div>
          {p.providerPaymentRef && (
            <div>
              <dt className="text-muted-foreground">
                {p.provider === "paypal"
                  ? "PayPal transaction ID"
                  : p.provider === "stripe"
                    ? "Stripe reference"
                    : "Provider reference"}
              </dt>
              <dd className="font-mono text-xs break-all">{p.providerPaymentRef}</dd>
            </div>
          )}
          <div>
            <dt className="text-muted-foreground">Fee rules</dt>
            <dd>Version {p.feeConfigVersion}</dd>
          </div>
          {p.provider === "test" && (
            <div>
              <dt className="text-muted-foreground">Mode</dt>
              <dd className="font-medium text-amber-800">Test checkout (no money moved)</dd>
            </div>
          )}
        </dl>
        {p.status === "succeeded" && (
          <p className="text-xs text-muted-foreground">This receipt is not a tax invoice.</p>
        )}
      </section>
    </div>
  );
}
