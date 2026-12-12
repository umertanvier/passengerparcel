"use client";

import { useId, useState } from "react";

const ALLOWANCE = 23;
/** Inside of the shell in the drawing, top to bottom. */
const TOP = 96;
const HEIGHT = 348;

/**
 * The idea of the site in one object: pack the suitcase with the slider and
 * see how much room is left. An illustration with an example allowance; it
 * doesn't feed into a listing.
 */
export function Suitcase() {
  const id = useId();
  const [packed, setPacked] = useState(15);
  const spare = ALLOWANCE - packed;
  const line = TOP + HEIGHT * (spare / ALLOWANCE);

  return (
    <figure className="mx-auto w-full max-w-md">
      <svg aria-hidden="true" viewBox="0 0 360 486" className="mx-auto w-full max-w-68">
        <defs>
          <clipPath id={`${id}-shell`}>
            <rect x="30" y={TOP} width="300" height={HEIGHT} rx="40" />
          </clipPath>
          <linearGradient id={`${id}-packed`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#15365f" />
            <stop offset="1" stopColor="var(--navy-deep)" />
          </linearGradient>
        </defs>
        {/* Handle and wheels */}
        <path
          d="M130 96V34a18 18 0 0 1 18-18h64a18 18 0 0 1 18 18v62"
          fill="none"
          stroke="var(--navy)"
          strokeWidth="9"
        />
        <rect x="72" y="440" width="40" height="32" rx="10" fill="var(--navy)" />
        <rect x="248" y="440" width="40" height="32" rx="10" fill="var(--navy)" />
        {/* Shell: the room left, then what's packed */}
        <g clipPath={`url(#${id}-shell)`}>
          <rect x="30" y={TOP} width="300" height={HEIGHT} fill="#cfe8f8" />
          <g
            className="transition-transform duration-500 ease-out"
            style={{ transform: `translateY(${line - TOP}px)` }}
          >
            <rect x="30" y={TOP} width="300" height={HEIGHT} fill={`url(#${id}-packed)`} />
            <rect x="30" y={TOP} width="300" height="4" fill="var(--sky)" />
          </g>
          <path
            d="M90 96v348M150 96v348M210 96v348M270 96v348"
            stroke="#fff"
            strokeOpacity="0.16"
            strokeWidth="5"
          />
        </g>
        <rect
          x="30"
          y={TOP}
          width="300"
          height={HEIGHT}
          rx="40"
          fill="none"
          stroke="var(--navy)"
          strokeWidth="7"
        />
      </svg>

      <figcaption className="mt-8">
        <output
          htmlFor={`${id}-range`}
          className="block font-heading text-5xl font-extrabold tracking-[-0.04em] text-navy sm:text-6xl"
        >
          {spare > 0 ? `${spare} kg to spare` : "Full this time"}
        </output>
        <label htmlFor={`${id}-range`} className="mt-5 block text-base text-navy/80">
          Packed: {packed} of {ALLOWANCE} kg
        </label>
        <input
          id={`${id}-range`}
          type="range"
          min={0}
          max={ALLOWANCE}
          value={packed}
          onChange={(e) => setPacked(Number(e.target.value))}
          aria-valuetext={`${packed} kg packed, ${spare} kg to spare`}
          className="mt-2 h-11 w-full cursor-grab accent-navy active:cursor-grabbing"
        />
        <p className="mt-1 text-sm leading-6 text-muted-foreground">
          An example. Your allowance depends on your airline and ticket.
        </p>
      </figcaption>
    </figure>
  );
}
