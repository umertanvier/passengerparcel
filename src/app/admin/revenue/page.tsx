import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { io } from "next/cache";
import { PageSkeleton } from "@/components/dashboard/page-skeleton";
import { PaymentStatusBadge } from "@/components/payments/payment-status";
import { Empty, PageHeader, Section, StatCard, dateTime } from "@/components/admin/ui";
import { getDb } from "@/db";
import { getRevenueReport } from "@/server/admin/analytics";
import { requireStaff } from "@/server/admin/guard";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Revenue" };

const PERIODS = [30, 90, 365] as const;

export default function RevenuePage(props: PageProps<"/admin/revenue">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Revenue searchParams={props.searchParams} />
    </Suspense>
  );
}

async function Revenue({
  searchParams,
}: {
  searchParams: PageProps<"/admin/revenue">["searchParams"];
}) {
  await requireStaff("/admin/revenue", "settings:manage");
  const raw = Number((await searchParams).days);
  const days = PERIODS.find((d) => d === raw) ?? 30;
  await io();
  const r = await getRevenueReport(getDb(), { days, now: new Date() });

  return (
    <div className="space-y-10">
      <PageHeader
        title="Revenue"
        description="Listing fees by currency, as charged (no conversion). Payouts and tax are handled in the payment provider’s dashboard."
      >
        <nav aria-label="Period" className="flex gap-1 rounded-xl border bg-white p-1">
          {PERIODS.map((p) => (
            <Link
              key={p}
              href={`/admin/revenue?days=${p}`}
              aria-current={p === days ? "page" : undefined}
              className={cn(
                "rounded-lg px-3 py-1.5 text-sm",
                p === days ? "bg-navy text-white" : "text-muted-foreground hover:bg-muted",
              )}
            >
              {p} days
            </Link>
          ))}
        </nav>
      </PageHeader>

      {r.needsReview.length > 0 && (
        <Section
          title={`Payments needing attention (${r.needsReview.length})`}
          description="Handle these in the payment provider’s dashboard (for example a refund that failed)."
        >
          <ul className="divide-y rounded-2xl border border-amber-300 bg-amber-50 text-sm">
            {r.needsReview.map((p) => (
              <li key={p.id} className="space-y-1 p-3">
                <p className="font-medium text-navy">{p.description}</p>
                <p className="text-amber-900">{p.reviewNote}</p>
                <p className="text-xs text-muted-foreground">
                  Payment {p.id} · {dateTime.format(p.createdAt)}
                </p>
              </li>
            ))}
          </ul>
        </Section>
      )}

      <Section title="Listing fees">
        {r.byCurrency.length === 0 ? (
          <Empty>No payments in this period.</Empty>
        ) : (
          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            {r.byCurrency.map((c) => (
              <StatCard
                key={c.currencyCode}
                label={`${c.currencyCode} · net of refunds`}
                value={c.net.formatted}
                hint={`${c.gross.formatted} from ${c.gross.count} payments · ${c.refunded.formatted} refunded (${c.refunded.count}) · ${c.failed} failed`}
              />
            ))}
          </div>
        )}
        {r.approxTotal && (
          <p className="text-sm text-muted-foreground">
            US and Canadian dollars together: about {r.approxTotal.formatted} net, at US$1 = CA$
            {r.approxTotal.rate.usdToCad} ({r.approxTotal.rate.source}). A guide only.
          </p>
        )}
        <p className="text-xs text-muted-foreground">
          Featured placements and advertising aren’t offered yet, so they have no revenue.
        </p>
      </Section>

      <Section title="Recent payments" description="Newest 50 in this period.">
        {r.recent.length === 0 ? (
          <Empty>No payments in this period.</Empty>
        ) : (
          <div className="overflow-x-auto rounded-2xl border bg-white">
            <table className="w-full text-sm">
              <thead className="border-b text-left text-muted-foreground">
                <tr>
                  <th className="p-3 font-medium">When</th>
                  <th className="p-3 font-medium">What</th>
                  <th className="p-3 font-medium">Who</th>
                  <th className="p-3 text-right font-medium">Amount</th>
                  <th className="p-3 font-medium">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {r.recent.map((p) => (
                  <tr key={p.id}>
                    <td className="p-3 whitespace-nowrap text-muted-foreground">
                      {dateTime.format(p.paidAt ?? p.createdAt)}
                    </td>
                    <td className="p-3 text-navy">
                      {p.description.replace(/^Listing fee: /, "")}
                      <span className="block text-xs text-muted-foreground">via {p.provider}</span>
                    </td>
                    <td className="p-3 text-muted-foreground">{p.email ?? "Deleted account"}</td>
                    <td className="p-3 text-right tabular-nums">{p.amount}</td>
                    <td className="p-3">
                      <PaymentStatusBadge status={p.status} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Section>
    </div>
  );
}
