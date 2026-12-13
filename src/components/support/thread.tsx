import { LockIcon, PaperclipIcon } from "lucide-react";
import { brand } from "@/config/brand.config";
import { formatBytes } from "@/lib/support";
import { cn } from "@/lib/utils";

type Message = {
  id: string;
  kind: "customer" | "staff" | "note" | "event";
  body: string;
  createdAt: Date;
  /** Staff view only. */
  authorName?: string | null;
  files: { id: string; fileName: string; contentType: string; sizeBytes: number }[];
};

const when = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "UTC",
});

/**
 * The conversation on a ticket. `viewer` decides whose messages sit on the
 * right, and whether staff names and internal notes are labelled.
 */
export function SupportThread({
  messages,
  viewer,
  customerName,
  fileBase,
}: {
  messages: Message[];
  viewer: "customer" | "staff";
  /** Staff view: how to name the customer. */
  customerName?: string;
  /** Where files are served for this viewer, without a trailing slash. */
  fileBase: string;
}) {
  return (
    <ol className="space-y-5" aria-label="Conversation">
      {messages.map((m) => {
        if (m.kind === "event") {
          return (
            <li key={m.id} className="flex items-center gap-3 text-xs text-muted-foreground">
              <span aria-hidden="true" className="h-px flex-1 bg-border" />
              <span>
                {m.body}
                {viewer === "staff" && m.authorName && ` by ${m.authorName}`} ·{" "}
                {when.format(m.createdAt)} UTC
              </span>
              <span aria-hidden="true" className="h-px flex-1 bg-border" />
            </li>
          );
        }
        const mine = viewer === "customer" ? m.kind === "customer" : m.kind !== "customer";
        const name =
          m.kind === "customer"
            ? viewer === "customer"
              ? "You"
              : (customerName ?? "Customer")
            : viewer === "customer"
              ? `${brand.name} Support`
              : (m.authorName ?? "Former staff member");
        return (
          <li key={m.id} className={cn("flex", mine ? "justify-end" : "justify-start")}>
            <div
              className={cn("max-w-[92%] min-w-0 sm:max-w-[80%]", m.kind === "note" && "w-full")}
            >
              <p
                className={cn(
                  "mb-1.5 flex flex-wrap items-baseline gap-x-2 px-1 text-xs text-muted-foreground",
                  mine && "justify-end",
                )}
              >
                <span className="font-semibold text-navy">{name}</span>
                <time dateTime={m.createdAt.toISOString()}>{when.format(m.createdAt)} UTC</time>
              </p>
              <div
                className={cn(
                  "rounded-2xl px-4 py-3 text-[15px] leading-6 sm:px-5",
                  m.kind === "note" &&
                    "border border-dashed border-amber-400 bg-amber-50 text-navy",
                  m.kind !== "note" && mine && "rounded-tr-md bg-navy text-white",
                  m.kind !== "note" && !mine && "rounded-tl-md border bg-white text-navy",
                )}
              >
                {m.kind === "note" && (
                  <p className="mb-1 flex items-center gap-1.5 text-xs font-semibold text-amber-900">
                    <LockIcon aria-hidden="true" className="size-3.5" /> Internal note. The customer
                    can’t see this.
                  </p>
                )}
                <p className="break-words whitespace-pre-wrap">{m.body}</p>
                {m.files.length > 0 && (
                  <ul className="mt-3 flex flex-wrap gap-2">
                    {m.files.map((f) => (
                      <li key={f.id} className="max-w-full">
                        <a
                          href={`${fileBase}/${f.id}`}
                          download
                          className={cn(
                            "flex min-h-10 max-w-full items-center gap-2 rounded-xl border px-3 py-1.5 text-sm transition-colors",
                            mine
                              ? "border-white/25 hover:bg-white/10"
                              : "border-border text-navy hover:bg-muted",
                          )}
                        >
                          <PaperclipIcon aria-hidden="true" className="size-4 shrink-0 text-sky" />
                          <span className="truncate">{f.fileName}</span>
                          <span
                            className={cn(
                              "shrink-0 text-xs",
                              mine ? "text-white/75" : "text-muted-foreground",
                            )}
                          >
                            {formatBytes(f.sizeBytes)}
                          </span>
                        </a>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          </li>
        );
      })}
    </ol>
  );
}
