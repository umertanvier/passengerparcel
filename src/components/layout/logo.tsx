import Link from "next/link";
import { brand } from "@/config/brand.config";
import { cn } from "@/lib/utils";

/** Brand mark: a route arc between two points. Swap for the final logo later. */
export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" aria-hidden="true" className={cn("size-8 shrink-0", className)}>
      <rect width="32" height="32" rx="9" fill="var(--navy)" />
      <path
        d="M8 22c3.5-9 12.5-12.5 16-12"
        fill="none"
        stroke="var(--sky)"
        strokeWidth="2.4"
        strokeLinecap="round"
        strokeDasharray="0.1 4.2"
      />
      <circle cx="8" cy="22" r="2.6" fill="#ffffff" />
      <circle cx="24" cy="10" r="2.6" fill="var(--sky)" />
    </svg>
  );
}

export function Logo({
  className,
  tone = "dark",
}: {
  className?: string;
  tone?: "dark" | "light";
}) {
  return (
    <Link
      href="/"
      className={cn(
        "inline-flex items-center gap-2.5 rounded-md font-heading text-lg font-semibold tracking-tight",
        tone === "dark" ? "text-navy" : "text-white",
        className,
      )}
      aria-label={`${brand.name} home`}
    >
      <LogoMark />
      <span>{brand.name}</span>
    </Link>
  );
}
