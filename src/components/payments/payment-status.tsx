import type { PaymentRow } from "@/server/payments/service";
import { cn } from "@/lib/utils";

export const PAYMENT_STATUS_LABELS: Record<PaymentRow["status"], string> = {
  pending: "Waiting for payment",
  succeeded: "Paid",
  failed: "Failed",
  cancelled: "Not completed",
  refunded: "Refunded",
};

const TONE: Record<PaymentRow["status"], string> = {
  pending: "bg-amber-100 text-amber-900",
  succeeded: "bg-emerald-100 text-emerald-900",
  failed: "bg-red-100 text-red-900",
  cancelled: "bg-muted text-muted-foreground",
  refunded: "bg-sky-mist text-navy",
};

export function PaymentStatusBadge({ status }: { status: PaymentRow["status"] }) {
  return (
    <span className={cn("rounded-full px-2.5 py-1 text-xs font-semibold", TONE[status])}>
      {PAYMENT_STATUS_LABELS[status]}
    </span>
  );
}
