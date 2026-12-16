import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { CheckedNote, GuideTable, MoreGuides, Source } from "@/components/guides/guide-page";
import { ListingCard } from "@/components/listings/listing-card";
import { PageHero, Prose } from "@/components/marketing/page-hero";
import { Section, SectionHeading } from "@/components/marketing/section";
import { JsonLd } from "@/components/seo/json-ld";
import { buttonVariants } from "@/components/ui/button";
import { guides, type RouteInfo } from "@/content/guides";
import { getDb } from "@/db";
import { env } from "@/env";
import { searchHref } from "@/lib/search-params";
import { breadcrumbs } from "@/lib/structured-data";
import { cn } from "@/lib/utils";
import { getSaveStates } from "@/server/listings/save-state";
import { searchListings } from "@/server/listings/search";

/** A route's own page: live trips first, then every way to send something, with sources. */
export function RoutePage({ route }: { route: RouteInfo }) {
  const name = `${route.from.name} to ${route.to.name}`;
  return (
    <>
      <JsonLd
        data={breadcrumbs([
          { name: "Guides", path: "/guides" },
          { name: route.heading, path: route.path },
        ])}
      />
      <PageHero eyebrow={name} title={route.heading} description={route.answer} />
      <Section>
        <SectionHeading
          title={`Travellers flying from ${name}`}
          description="Live listings, soonest departure first. Each price is set by the traveller. We haven’t checked anyone’s identity, flight or airline rules."
        />
        <Suspense
          fallback={
            <div className="mt-10 h-56 animate-pulse rounded-2xl bg-muted" aria-hidden="true" />
          }
        >
          <RouteListings route={route} />
        </Suspense>
      </Section>
      <Section tone="muted">
        <Prose>
          <h2>Every way to send it, compared</h2>
          <GuideTable
            caption={`Ways to send something from ${name}`}
            head={["Option", "Limit or price", "Good for", "Source"]}
            rows={route.options.map((o) => [
              o.name,
              o.limit,
              o.goodFor,
              <Source key={o.source.url} href={o.source.url}>
                {o.source.label}
              </Source>,
            ])}
          />
          <p>
            Get a quote for your exact weight before you decide, and compare the total with a
            traveller’s price per kg multiplied by the weight.
          </p>

          <h2>Before you ask a traveller</h2>
          <ul>
            <li>
              <strong>Check the airline.</strong> Some, including Emirates, tell passengers not to
              accept items from other people. See{" "}
              <Link href={guides.airlineRules.path}>what each airline says</Link>.
            </li>
            <li>
              <strong>Keep it open.</strong> The traveller should open, inspect and photograph the
              item. A sealed package should always be refused.
            </li>
            <li>
              <strong>Choose something simple.</strong> No medicines, cash, valuables, phones or
              loose batteries. Read the{" "}
              <Link href="/legal/prohibited-items">prohibited items list</Link>.
            </li>
            <li>
              <strong>Don’t pay in advance.</strong> Agree the details in writing and meet in a
              public place.
            </li>
          </ul>

          <h2>Customs in Pakistan</h2>
          <p>
            Passengers can bring personal items and genuine gifts within set allowances. Goods
            brought in for financial gain get none, and can be fined at 30% of their value. Our{" "}
            <Link href={guides.pakistanCustoms.path}>guide to Pakistan’s baggage rules</Link> gives
            the limits with rule numbers.
          </p>
          {route.note && (
            <>
              <h2>Official advice to know about</h2>
              <p>
                {route.note.text} Read the advice from the{" "}
                <Source href={route.note.source.url}>{route.note.source.label}</Source>.
              </p>
            </>
          )}
        </Prose>
        <CheckedNote checked={route.checked} />
        <MoreGuides current={route.path} />
      </Section>
    </>
  );
}

async function RouteListings({ route }: { route: RouteInfo }) {
  await connection(); // visibility depends on the current time
  const filters = {
    from: route.from.search,
    to: route.to.search,
    sort: "soonest" as const,
    page: 1,
  };
  const result = await searchListings(getDb(), filters, {
    includeDemo: env.APP_ENV !== "production",
  });
  const href = searchHref(filters);
  const listings = result.listings.slice(0, 6);
  const now = new Date();
  const saveState = await getSaveStates(listings, route.path);

  return (
    <>
      {listings.length > 0 ? (
        <ul className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {listings.map((l) => (
            <li key={l.id}>
              <ListingCard listing={l} now={now} save={saveState(l.id)} />
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-10 max-w-2xl rounded-2xl border border-dashed border-input bg-muted/60 p-6 leading-7 text-muted-foreground">
          Nobody has listed this route right now. Set an alert and we’ll email you when someone
          does, or compare the other options below.
        </p>
      )}
      <div className="mt-8 flex flex-wrap gap-3">
        <Link
          href={`${href}#save-search`}
          className={cn(buttonVariants({ size: "lg" }), "h-11 px-5")}
        >
          Email me about new trips
        </Link>
        <Link
          href={href}
          className={cn(buttonVariants({ variant: "outline", size: "lg" }), "h-11 px-5")}
        >
          Search by date and weight
        </Link>
      </div>
    </>
  );
}
