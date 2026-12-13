import {
  PRIORITY_LABELS,
  STATUS_LABELS,
  type SupportPriority,
  type SupportStatus,
} from "@/lib/support";
import { cn } from "@/lib/utils";

const STATUS_TONE: Record<SupportStatus, string> = {
  open: "bg-sky-mist text-[#145a85]",
  in_progress: "bg-indigo-100 text-indigo-900",
  awaiting_customer: "bg-amber-100 text-amber-900",
  resolved: "bg-emerald-100 text-emerald-900",
};

export function TicketStatus({ status }: { status: SupportStatus }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold whitespace-nowrap",
        STATUS_TONE[status],
      )}
    >
      <span aria-hidden="true" className="size-1.5 rounded-full bg-current" />
      {STATUS_LABELS[status]}
    </span>
  );
}

const PRIORITY_TONE: Record<SupportPriority, string> = {
  low: "text-muted-foreground",
  normal: "text-navy",
  high: "font-semibold text-amber-800",
  urgent: "font-semibold text-red-800",
};

export function TicketPriority({ priority }: { priority: SupportPriority }) {
  return (
    <span className={cn("text-xs", PRIORITY_TONE[priority])}>{PRIORITY_LABELS[priority]}</span>
  );
}
