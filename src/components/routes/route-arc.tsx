import type { CSSProperties } from "react";
import type { RouteCountry } from "@/lib/routes";

const ARC = "M70 170 C 220 22, 420 22, 570 170";

/**
 * The flight between two countries: a dotted path that draws itself, a plane
 * flying along it, and a pulse at each airport. Decoration only; the route is
 * also stated in text next to it.
 */
export function RouteArc({ from, to }: { from: RouteCountry; to: RouteCountry }) {
  return (
    <div className="relative">
      <svg
        viewBox="0 0 640 210"
        className="h-auto w-full overflow-visible"
        aria-hidden="true"
        focusable="false"
      >
        <path
          d={ARC}
          fill="none"
          stroke="rgba(255,255,255,0.16)"
          strokeWidth="2"
          strokeDasharray="2 9"
          strokeLinecap="round"
        />
        <path
          d={ARC}
          pathLength={1}
          fill="none"
          stroke="var(--sky)"
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeDasharray="1"
          className="route-trail"
        />
        {[70, 570].map((x) => (
          <g key={x}>
            <circle cx={x} cy={170} r="7" fill="var(--sky)" opacity="0.5" className="route-ping" />
            <circle cx={x} cy={170} r="7" fill="var(--sky)" />
            <circle cx={x} cy={170} r="3" fill="var(--navy-deep)" />
          </g>
        ))}
        <g className="route-plane" style={{ "--route-path": `path("${ARC}")` } as CSSProperties}>
          <path
            d="M15 0c0-1.300-1.500-2-3-2H4.500L-3-10h-3l4 8h-8l-3-3.500h-2.500l2 5.500-2 5.500H-13l3-3.500h8l-4 8h3l7.500-8H12c1.500 0 3-.700 3-2z"
            fill="#ffffff"
          />
        </g>
      </svg>
      <div className="mt-1 flex items-start justify-between gap-6 px-[4%]">
        <Airport country={from} label="From" />
        <Airport country={to} label="To" align="right" />
      </div>
    </div>
  );
}

function Airport({
  country,
  label,
  align = "left",
}: {
  country: RouteCountry;
  label: string;
  align?: "left" | "right";
}) {
  return (
    <div className={align === "right" ? "text-right" : undefined}>
      <p className="text-xs font-semibold tracking-[0.2em] text-sky uppercase">{label}</p>
      <p className="font-heading text-4xl font-extrabold tracking-tight text-white tabular-nums sm:text-5xl">
        {country.code}
      </p>
      <p className="text-sm text-white/70">{country.name}</p>
    </div>
  );
}
