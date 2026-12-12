import type { ComponentType, ReactNode } from "react";
import Link from "next/link";
import { ArrowRightIcon, CheckIcon, LuggageIcon, MinusIcon, SearchIcon } from "lucide-react";
import { LogoMark } from "@/components/layout/logo";
import { cn } from "@/lib/utils";

type Icon = ComponentType<{ className?: string }>;

/**
 * The navy feature that carries the key points of every section of the Terms.
 * It opens with a statement; the parts below fill the body: a pair of lists, a
 * grid of points, a route of steps, a sum or a closing band.
 */
export function Panel({ statement, children }: { statement: ReactNode; children: ReactNode }) {
  return (
    <div className="relative isolate my-10 overflow-hidden rounded-3xl bg-navy text-white has-data-band:bg-sky-mist [&_a]:text-white! [&_a:hover]:text-sky! [&_strong]:text-white!">
      <div
        aria-hidden="true"
        className="absolute inset-x-0 top-0 bottom-12 -z-10 bg-navy bg-[radial-gradient(34rem_20rem_at_50%_-10%,rgba(56,163,224,0.3),transparent_70%)]"
      />
      <p className="px-6 pt-10 pb-9 font-heading text-2xl leading-[1.25] font-semibold tracking-[-0.02em] text-balance sm:px-10 sm:pt-12 sm:pb-10 sm:text-[2rem]">
        {statement}
      </p>
      {children}
    </div>
  );
}

/** Who deals with whom: the platform connects, the two people arrange. */
export function ConnectionDiagram() {
  return (
    <div className="grid grid-cols-[auto_1fr_auto] items-start gap-x-2 px-6 pb-10 sm:gap-x-5 sm:px-10">
      <Person icon={LuggageIcon} label="Traveller" />
      <div className="relative text-center">
        <span
          aria-hidden="true"
          className="absolute inset-x-0 top-7 border-t-2 border-dashed border-sky/60"
        />
        <span className="relative mx-auto mt-1.5 block w-fit rounded-[13px] bg-navy p-1.5">
          <LogoMark className="size-8 rounded-[10px] ring-1 ring-white/30" />
        </span>
        <p className="mx-auto mt-2 max-w-52 text-sm leading-5 text-white/80">
          We list and connect. They arrange directly.
        </p>
      </div>
      <Person icon={SearchIcon} label="Person seeking space" />
    </div>
  );
}

function Person({ icon, label }: { icon: Icon; label: string }) {
  return (
    <div className="flex w-20 flex-col items-center text-center sm:w-28">
      <IconDisc icon={icon} className="size-14" />
      <span className="mt-3 text-sm leading-5 font-semibold">{label}</span>
    </div>
  );
}

function IconDisc({ icon: Icon, className }: { icon: Icon; className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "grid shrink-0 place-items-center rounded-full border border-white/25 bg-white/8 text-sky",
        className,
      )}
    >
      <Icon className="size-5" />
    </span>
  );
}

type ListSide = { title: string; items: ReactNode[] };

/** Two facing lists: what applies on the left, what doesn't on the right. */
export function PanelSplit({ yes, no }: { yes: ListSide; no: ListSide }) {
  return (
    <div className="grid border-t border-white/12 sm:grid-cols-2">
      <SideList {...yes} icon={CheckIcon} iconClass="text-sky" />
      <SideList
        {...no}
        icon={MinusIcon}
        iconClass="text-white/55"
        className="border-t border-white/12 bg-navy-deep/45 sm:border-t-0 sm:border-l"
      />
    </div>
  );
}

function SideList({
  title,
  items,
  icon: Icon,
  iconClass,
  className,
}: ListSide & { icon: Icon; iconClass: string; className?: string }) {
  return (
    <div className={cn("px-6 py-8 sm:px-10", className)}>
      <h3 className="text-base font-semibold">{title}</h3>
      <ul className="mt-4 space-y-3 text-[15px] leading-6 text-white/85">
        {items.map((item, i) => (
          <li key={i} className="flex gap-3">
            <span aria-hidden="true" className="mt-1 shrink-0">
              <Icon className={cn("size-4", iconClass)} />
            </span>
            <span>{item}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Points with an icon each, separated by hairlines. An odd last point takes the full row. */
export function PanelPoints({
  points,
}: {
  points: { icon: Icon; title?: string; body: ReactNode }[];
}) {
  return (
    <ul className="grid gap-px border-t border-white/12 bg-white/12 sm:grid-cols-2">
      {points.map(({ icon, title, body }, i) => (
        <li
          key={i}
          className="flex gap-4 bg-[#0c2240] px-6 py-6 sm:px-10 sm:py-7 sm:last:odd:col-span-2"
        >
          <IconDisc icon={icon} className="size-11" />
          <div
            className={cn("min-w-0 text-[15px] leading-6 text-white/85", !title && "self-center")}
          >
            {title && <h3 className="mb-1 text-base font-semibold text-white">{title}</h3>}
            <p>{body}</p>
          </div>
        </li>
      ))}
    </ul>
  );
}

/** Stops along a dashed route: down the page on phones, across it on wider screens. */
export function PanelRoute({ steps }: { steps: { title: string; body: string }[] }) {
  return (
    <ol className="grid px-6 pb-10 sm:grid-cols-3 sm:px-10">
      {steps.map((s, i) => {
        const last = i === steps.length - 1;
        return (
          <li
            key={s.title}
            className="relative pb-7 pl-9 last:pb-0 sm:pt-9 sm:pr-6 sm:pb-0 sm:pl-0"
          >
            {!last && (
              <span
                aria-hidden="true"
                className="absolute top-5 bottom-[-4px] left-[7px] border-l-2 border-dashed border-sky/60 sm:top-[7px] sm:right-1 sm:bottom-auto sm:left-6 sm:border-t-2 sm:border-l-0"
              />
            )}
            <span
              aria-hidden="true"
              className={cn(
                "absolute top-1 left-0 size-4 rounded-full border-[3px] sm:top-0",
                last ? "border-white bg-sky" : "border-sky bg-navy",
              )}
            />
            <h3 className="text-base font-semibold">{s.title}</h3>
            <p className="mt-1 text-[15px] leading-6 text-white/80">{s.body}</p>
          </li>
        );
      })}
    </ol>
  );
}

/** A worked listing-fee example, set like a sum. */
export function PanelSum({
  caption,
  value,
  percent,
  fee,
}: Record<"caption" | "value" | "percent" | "fee", string>) {
  return (
    <figure className="px-6 pb-10 sm:px-10">
      <figcaption className="text-[15px] text-white/80">{caption}</figcaption>
      <dl className="mt-4 grid gap-4 border-t border-dashed border-white/25 pt-5 sm:grid-cols-3">
        <Term label="Listing value" value={value} />
        <Term label="Fee rate" value={percent} operator="×" />
        <Term label="Listing fee" value={fee} operator="=" strong />
      </dl>
    </figure>
  );
}

function Term({
  label,
  value,
  operator,
  strong,
}: {
  label: string;
  value: string;
  operator?: string;
  strong?: boolean;
}) {
  return (
    <div className="flex items-baseline justify-between gap-4 sm:block">
      <dt className={cn("text-[15px] leading-6 text-white/80", operator && "sm:pl-9")}>{label}</dt>
      <dd
        className={cn(
          "font-heading text-3xl font-bold tracking-[-0.02em] sm:text-4xl",
          strong && "text-sky",
        )}
      >
        {operator && (
          <span
            aria-hidden="true"
            className="mr-2 inline-block w-7 text-center text-2xl font-medium text-white/60"
          >
            {operator}
          </span>
        )}
        {value}
      </dd>
    </div>
  );
}

/** A closing band for the one point that must not be missed. */
export function PanelBand({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div data-band className="bg-sky-mist px-6 py-7 text-navy sm:px-10">
      <h3 className="text-lg font-semibold">{title}</h3>
      <p className="mt-1.5 max-w-[42rem] text-base leading-7 text-navy/85">{children}</p>
    </div>
  );
}

/** Links out of a panel, set as a row of their own. */
export function PanelLinks({ links }: { links: { href: string; label: string }[] }) {
  return (
    <ul className="grid gap-px border-t border-white/12 bg-white/12 sm:auto-cols-fr sm:grid-flow-col">
      {links.map((l) => (
        <li key={l.href} className="bg-navy-deep">
          <Link
            href={l.href}
            className="group/go flex min-h-14 items-center justify-between gap-4 px-6 py-4 text-base font-semibold no-underline! -outline-offset-4 sm:px-10"
          >
            {l.label}
            <ArrowRightIcon
              aria-hidden="true"
              className="size-4 shrink-0 text-sky transition-transform duration-200 group-hover/go:translate-x-1"
            />
          </Link>
        </li>
      ))}
    </ul>
  );
}
