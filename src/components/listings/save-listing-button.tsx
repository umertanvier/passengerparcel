"use client";

import { useEffect, useRef, useState } from "react";
import { useAction } from "@/lib/use-action";
import Link from "next/link";
import { StarIcon } from "lucide-react";
import { setListingSavedAction } from "@/app/listings/saved-actions";
import { cn } from "@/lib/utils";

export type SaveState =
  { signedIn: true; saved: boolean } | { signedIn: false; signInHref: string };

type Variant = "card" | "hero";

/**
 * Star a listing to come back to it later. Updates straight away and rolls
 * back if the server says no. Signed-out visitors are sent to sign in.
 */
export function SaveListingButton({
  listingId,
  state,
  variant = "card",
  className,
  noun = "listing",
}: {
  listingId: string;
  /** What is being saved: "listing" or "request". */
  noun?: "listing" | "request";
  state: SaveState;
  variant?: Variant;
  className?: string;
}) {
  const [saved, setSaved] = useState(state.signedIn ? state.saved : false);
  const [justSaved, setJustSaved] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);

  const flash = (text: string) => {
    setMessage(text);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      setMessage(null);
      setJustSaved(false);
    }, 2200);
  };

  const [pending, start] = useAction((text) => {
    setSaved((v) => !v);
    setJustSaved(false);
    flash(text);
  });

  const label = saved ? "Saved" : "Save";
  const tip = message ?? (saved ? "Saved to your list" : "Save for later");

  if (!state.signedIn) {
    return (
      <Link
        href={state.signInHref}
        aria-label={`Sign in to save this ${noun}`}
        className={cn(shell(variant, false), className)}
      >
        <Star variant={variant} saved={false} pop={false} />
        {variant === "hero" && <span>Save</span>}
        {variant === "card" && <Tip text="Sign in to save" />}
      </Link>
    );
  }

  const toggle = () => {
    if (pending) return;
    const next = !saved;
    setSaved(next);
    setJustSaved(next);
    start(async () => {
      const res = await setListingSavedAction(listingId, next);
      if (!res.ok) {
        setSaved(!next);
        setJustSaved(false);
        flash(res.error);
        return;
      }
      flash(next ? "Saved to your list" : "Removed from saved");
    });
  };

  return (
    <button
      type="button"
      onClick={toggle}
      aria-pressed={saved}
      aria-label={saved ? `Saved. Remove from saved ${noun}s` : `Save this ${noun}`}
      className={cn(shell(variant, saved), className)}
    >
      <Star variant={variant} saved={saved} pop={justSaved} />
      {variant === "hero" && <span>{label}</span>}
      {variant === "card" && <Tip text={tip} visible={message !== null} />}
      <span className="sr-only" aria-live="polite">
        {message ?? ""}
      </span>
    </button>
  );
}

function shell(variant: Variant, saved: boolean) {
  if (variant === "hero") {
    return cn(
      "group/save relative z-10 inline-flex h-10 items-center gap-2 rounded-full px-4 text-sm font-semibold ring-1 backdrop-blur transition-all outline-none focus-visible:ring-2 focus-visible:ring-amber-300",
      saved
        ? "bg-amber-400/15 text-amber-200 ring-amber-300/50 hover:bg-amber-400/25"
        : "bg-white/10 text-white ring-white/20 hover:bg-white/20 hover:ring-white/35",
    );
  }
  return cn(
    "group/save relative z-10 inline-flex size-10 shrink-0 items-center justify-center rounded-full shadow-sm ring-1 backdrop-blur transition-all duration-200 outline-none hover:-translate-y-px hover:shadow-md focus-visible:ring-2 focus-visible:ring-amber-400 motion-reduce:transition-none motion-reduce:hover:translate-y-0",
    saved
      ? "bg-linear-to-br from-amber-50 to-amber-100 ring-amber-300"
      : "bg-white/90 ring-sky/20 hover:ring-amber-300",
  );
}

function Star({ variant, saved, pop }: { variant: Variant; saved: boolean; pop: boolean }) {
  return (
    <span className="relative inline-flex">
      {pop && (
        <span
          aria-hidden="true"
          className="absolute inset-0 animate-star-burst rounded-full bg-amber-300 motion-reduce:hidden"
        />
      )}
      <StarIcon
        aria-hidden="true"
        className={cn(
          "relative transition-colors duration-200",
          variant === "hero" ? "size-4" : "size-[18px]",
          pop && "animate-star-pop motion-reduce:animate-none",
          saved
            ? "fill-amber-400 text-amber-500"
            : variant === "hero"
              ? "text-white group-hover/save:text-amber-200"
              : "text-navy/55 group-hover/save:text-amber-500",
        )}
      />
    </span>
  );
}

/** Small label under the star on hover, focus, or briefly after a change. */
function Tip({ text, visible = false }: { text: string; visible?: boolean }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "pointer-events-none absolute top-full right-0 mt-2 rounded-lg bg-navy px-2.5 py-1 text-xs font-medium whitespace-nowrap text-white opacity-0 shadow-lg transition-opacity duration-150 group-hover/save:opacity-100 group-focus-visible/save:opacity-100",
        visible && "opacity-100",
      )}
    >
      {text}
    </span>
  );
}
