import type { Metadata } from "next";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import { FlaskConicalIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { getDb } from "@/db";
import { formatMoney } from "@/lib/listing-rules";
import { requireUser } from "@/server/auth";
import { isTestCheckoutEnabled } from "@/server/payments";
import { getPaymentForTestCheckout } from "@/server/payments/service";
import { completeTestCheckout } from "./actions";

export const metadata: Metadata = { title: "Test checkout", robots: { index: false } };

/**
 * Stand-in for PayPal's checkout while no PayPal keys are configured.
 * 404 in production and whenever PayPal is set up.
 */
export default function TestCheckoutPage(props: PageProps<"/dev/checkout/[paymentId]">) {
  return (
    <div className="mx-auto w-full max-w-lg px-4 py-12 sm:px-6">
      <Suspense fallback={<p className="text-muted-foreground">Loading…</p>}>
        <Checkout params={props.params} />
      </Suspense>
    </div>
  );
}

async function Checkout({ params }: Pick<PageProps<"/dev/checkout/[paymentId]">, "params">) {
  const { paymentId } = await params;
  if (!isTestCheckoutEnabled()) notFound();
  const user = await requireUser(`/dev/checkout/${encodeURIComponent(paymentId)}`);
  const p = await getPaymentForTestCheckout(getDb(), paymentId);
  if (!p || p.userId !== user.id || p.provider !== "test") notFound();
  const amount = formatMoney(p.amountMinor, p.currencyCode, p.minorUnits);
  const open = p.status === "pending";

  return (
    <div className="space-y-6">
      <div className="flex gap-3 rounded-2xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950">
        <FlaskConicalIcon className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
        <p>
          <strong>Test checkout (development only).</strong> No card is needed and no money moves.
          With PayPal keys configured, people pay on PayPal’s secure page instead.
        </p>
      </div>
      <div className="rounded-2xl border bg-white p-6">
        <p className="text-sm text-muted-foreground">{p.description}</p>
        <p className="font-display mt-2 text-3xl font-bold text-navy">{amount}</p>
        {open ? (
          <div className="mt-6 grid gap-3">
            <form action={completeTestCheckout.bind(null, p.id, "pay")}>
              <Button type="submit" size="lg" className="h-12 w-full rounded-xl">
                Pay {amount} (test)
              </Button>
            </form>
            <form action={completeTestCheckout.bind(null, p.id, "decline")}>
              <Button type="submit" variant="outline" size="lg" className="h-12 w-full rounded-xl">
                Simulate a declined card
              </Button>
            </form>
            <form action={completeTestCheckout.bind(null, p.id, "cancel")}>
              <Button type="submit" variant="ghost" className="w-full rounded-xl">
                Cancel and go back
              </Button>
            </form>
          </div>
        ) : (
          <p className="mt-6 text-sm text-muted-foreground">
            This checkout is closed ({p.status}).
          </p>
        )}
      </div>
    </div>
  );
}
