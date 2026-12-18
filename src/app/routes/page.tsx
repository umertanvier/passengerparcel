import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { io } from "next/cache";
import { ArrowRightIcon, SearchIcon } from "lucide-react";
import { RouteTicket } from "@/components/routes/route-ticket";
import { buttonVariants } from "@/components/ui/button";
import { getDb } from "@/db";
import { env } from "@/env";
import { pageMetadata } from "@/lib/seo";
import { cn } from "@/lib/utils";
import { listRoutes } from "@/server/routes/service";

export const metadata: Metadata = pageMetadata({
  title: "Routes: spare luggage space by country",
  description:
    "Browse the routes travellers fly, from Canada, the UK and the UAE to Pakistan and back. See live listings, get alerts for new trips, and check the rules before you travel.",
  path: "/routes",
});

export default function RoutesPage() {
  return (
    <>
      <section className="relative isolate overflow-hidden bg-navy-deep text-white">
        <div
          aria-hidden="true"
          className="absolute inset-0 -z-10 bg-[radial-gradient(ellipse_at_top_right,rgba(56,163,224,0.3),transparent_55%)]"
        />
        <div
          aria-hidden="true"
          className="absolute inset-0 -z-10 bg-[radial-gradient(rgba(255,255,255,0.09)_1px,transparent_1px)] [mask-image:linear-gradient(to_bottom,black,transparent_85%)] [background-size:22px_22px]"
        />
        <div className="mx-auto max-w-7xl px-4 pt-14 pb-16 sm:px-6 sm:pt-20 sm:pb-20 lg:px-8">
          <p className="text-sm font-semibold tracking-wide text-sky uppercase">Routes</p>
          <h1 className="mt-4 max-w-3xl text-4xl leading-[1.05] font-extrabold sm:text-6xl">
            Where travellers are flying
          </h1>
          <p className="mt-6 max-w-2xl text-lg leading-8 text-white/75">
            Each route brings together the trips listed between two countries, the rules to check
            before you travel, and alerts for the next departure.
          </p>
        </div>
      </section>

      <section className="bg-white">
        <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6 sm:py-20 lg:px-8">
          <Suspense
            fallback={
              <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3" aria-hidden="true">
                {[0, 1, 2].map((i) => (
                  <div key={i} className="h-56 animate-pulse rounded-3xl bg-muted" />
                ))}
              </div>
            }
          >
            <Routes />
          </Suspense>

          <div className="mt-14 flex flex-col items-start justify-between gap-5 rounded-3xl border border-dashed border-input bg-muted/60 p-7 sm:flex-row sm:items-center">
            <div>
              <h2 className="text-xl font-semibold text-navy">Flying somewhere else?</h2>
              <p className="mt-1 text-muted-foreground">
                A route gets its own page as soon as travellers list trips on it. Search every
                listing in the meantime.
              </p>
            </div>
            <Link
              href="/explore"
              className={cn(buttonVariants({ size: "lg" }), "h-11 shrink-0 px-5")}
            >
              <SearchIcon data-icon="inline-start" /> Search all listings
              <ArrowRightIcon data-icon="inline-end" />
            </Link>
          </div>
        </div>
      </section>
    </>
  );
}

async function Routes() {
  await io(); // listings go live and end over time
  const routes = await listRoutes(getDb(), { includeDemo: env.APP_ENV !== "production" });
  return (
    <>
      <h2 className="sr-only">All routes</h2>
      <ul className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {routes.map((r) => (
          <li key={r.path} className="route-reveal">
            <RouteTicket route={r} />
          </li>
        ))}
      </ul>
    </>
  );
}
