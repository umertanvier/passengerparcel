import type { ReactNode } from "react";
import { STATUS_LABELS, type ListingStatus } from "@/lib/listing-rules";
import { cn } from "@/lib/utils";

export const STATUS_TONE: Record<ListingStatus, string> = {
  draft: "bg-muted text-muted-foreground",
  pending_payment: "bg-amber-100 text-amber-900",
  pending_moderation: "bg-sky-mist text-navy",
  published: "bg-emerald-100 text-emerald-900",
  paused: "bg-slate-200 text-slate-800",
  expired: "bg-muted text-muted-foreground",
  removed_by_publisher: "bg-muted text-muted-foreground",
  removed_by_admin: "bg-red-100 text-red-900",
  payment_failed: "bg-red-100 text-red-900",
};

export function ListingStatusBadge({ status }: { status: ListingStatus }) {
  return (
    <span
      className={cn(
        "inline-flex rounded-full px-2.5 py-0.5 text-xs font-medium",
        STATUS_TONE[status],
      )}
    >
      {STATUS_LABELS[status]}
    </span>
  );
}

export function Pill({
  children,
  tone = "muted",
}: {
  children: ReactNode;
  tone?: "muted" | "warn" | "danger" | "ok" | "info";
}) {
  const tones = {
    muted: "bg-muted text-muted-foreground",
    warn: "bg-amber-100 text-amber-900",
    danger: "bg-red-100 text-red-900",
    ok: "bg-emerald-100 text-emerald-900",
    info: "bg-sky-mist text-navy",
  };
  return (
    <span className={cn("inline-flex rounded-full px-2.5 py-0.5 text-xs font-medium", tones[tone])}>
      {children}
    </span>
  );
}

export function PageHeader({
  title,
  description,
  children,
}: {
  title: string;
  description?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 className="text-3xl font-bold text-navy">{title}</h1>
        {description && <p className="mt-1 max-w-2xl text-muted-foreground">{description}</p>}
      </div>
      {children}
    </div>
  );
}

export function StatCard({
  label,
  value,
  hint,
  href,
}: {
  label: string;
  value: ReactNode;
  hint?: ReactNode;
  href?: string;
}) {
  const body = (
    <>
      <p className="text-sm text-muted-foreground">{label}</p>
      <p className="mt-1 text-2xl font-bold text-navy tabular-nums">{value}</p>
      {hint && <p className="mt-1 text-xs text-muted-foreground">{hint}</p>}
    </>
  );
  return href ? (
    <a
      href={href}
      className="block rounded-2xl border bg-white p-4 transition-colors hover:bg-muted/40"
    >
      {body}
    </a>
  ) : (
    <div className="rounded-2xl border bg-white p-4">{body}</div>
  );
}

export function Section({
  title,
  description,
  children,
}: {
  title: string;
  description?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="space-y-3">
      <div>
        <h2 className="text-lg font-semibold text-navy">{title}</h2>
        {description && <p className="text-sm text-muted-foreground">{description}</p>}
      </div>
      {children}
    </section>
  );
}

export function Empty({ children }: { children: ReactNode }) {
  return (
    <p className="rounded-2xl border border-dashed bg-white p-6 text-center text-sm text-muted-foreground">
      {children}
    </p>
  );
}

/**
 * Simple accessible bar list: each row shows its label, value and a bar
 * scaled to the largest value. A table underneath carries the numbers.
 */
export function BarList({
  rows,
  valueLabel,
}: {
  rows: { label: string; value: number; note?: string }[];
  valueLabel: string;
}) {
  const max = Math.max(1, ...rows.map((r) => r.value));
  return (
    <table className="w-full text-sm">
      <thead className="sr-only">
        <tr>
          <th>Item</th>
          <th>{valueLabel}</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((r) => (
          <tr key={r.label} className="align-middle">
            <td className="w-1/2 py-1.5 pr-3">
              <span className="text-navy">{r.label}</span>
              {r.note && <span className="ml-2 text-xs text-muted-foreground">{r.note}</span>}
            </td>
            <td className="py-1.5">
              <div className="flex items-center gap-2">
                <div className="h-2.5 flex-1 rounded-full bg-muted">
                  <div
                    className="h-2.5 rounded-full bg-sky"
                    style={{ width: `${(r.value / max) * 100}%` }}
                  />
                </div>
                <span className="w-10 text-right text-navy tabular-nums">{r.value}</span>
              </div>
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/** Vertical bars over time (weeks or days). Zero periods are shown, not skipped. */
export function TimeBars({
  points,
  label,
}: {
  points: { key: string; label: string; value: number }[];
  label: string;
}) {
  const max = Math.max(1, ...points.map((p) => p.value));
  return (
    <figure className="rounded-2xl border bg-white p-4">
      <figcaption className="sr-only">{label}</figcaption>
      <div
        className="flex h-32 items-end gap-1"
        role="img"
        aria-label={`${label}: ${points.map((p) => `${p.label} ${p.value}`).join(", ")}`}
      >
        {points.map((p) => (
          <div
            key={p.key}
            className="flex h-full flex-1 flex-col justify-end"
            title={`${p.label}: ${p.value}`}
          >
            <div
              className="rounded-t bg-sky"
              style={{
                height: `${Math.max(p.value ? 4 : 1, (p.value / max) * 100)}%`,
                opacity: p.value ? 1 : 0.25,
              }}
            />
          </div>
        ))}
      </div>
      <div className="mt-2 flex justify-between text-xs text-muted-foreground">
        <span>{points[0]?.label}</span>
        <span>max {max === 1 && !points.some((p) => p.value) ? 0 : max}</span>
        <span>{points.at(-1)?.label}</span>
      </div>
    </figure>
  );
}

export const dateTime = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "UTC",
  timeZoneName: "short",
});

export const dateOnly = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "UTC",
});

export function percent(n: number | null) {
  return n === null ? "–" : `${(n * 100).toFixed(n < 0.1 ? 1 : 0)}%`;
}
