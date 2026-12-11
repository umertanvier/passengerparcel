import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { PageSkeleton } from "@/components/dashboard/page-skeleton";
import { PaymentStatusBadge } from "@/components/payments/payment-status";
import { getDb } from "@/db";
import { formatMoney } from "@/lib/listing-rules";
import { requireUser } from "@/server/auth";
import { getUserPayments } from "@/server/payments/service";

export const metadata: Metadata = { title: "Payments" };

export default function PaymentsPage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Payments />
    </Suspense>
  );
}

const dateFormat = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "UTC",
});

async function Payments() {
  const user = await requireUser("/dashboard/payments");
  const payments = await getUserPayments(getDb(), user.id);

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-3xl font-bold text-navy">Payments</h1>
        <p className="mt-1 text-muted-foreground">Listing fees you’ve paid or started paying.</p>
      </div>
      {payments.length === 0 ? (
        <p className="rounded-2xl border border-dashed bg-white p-8 text-center text-muted-foreground">
          No payments yet. You pay a small fee when you publish a listing.
        </p>
      ) : (
        <ul className="divide-y rounded-2xl border bg-white">
          {payments.map((p) => (
            <li key={p.id}>
              <Link
                href={`/dashboard/payments/${p.id}`}
                className="flex flex-wrap items-center justify-between gap-3 p-4 hover:bg-muted/40 sm:p-5"
              >
                <div className="min-w-0">
                  <p className="font-medium text-navy">
                    {p.description.replace(/^Listing fee: /, "")}
                  </p>
                  <p className="text-sm text-muted-foreground">
                    Listing fee · {dateFormat.format(p.paidAt ?? p.createdAt)}
                  </p>
                </div>
                <div className="flex items-center gap-3">
                  <span className="font-semibold text-navy tabular-nums">
                    {formatMoney(p.amountMinor, p.currencyCode, p.minorUnits)}
                  </span>
                  <PaymentStatusBadge status={p.status} />
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
