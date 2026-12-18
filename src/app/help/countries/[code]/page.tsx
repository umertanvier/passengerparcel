import type { Metadata } from "next";
import { cache, Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { io } from "next/cache";
import { ArrowLeftIcon, ExternalLinkIcon, PhoneIcon, ShieldAlertIcon } from "lucide-react";
import { HelpLinkList } from "@/components/help/help-link-list";
import { OfflineReady } from "@/components/help/offline-ready";
import { RelatedGuides } from "@/components/help/related-guides";
import { ReportOutdated } from "@/components/help/report-outdated";
import { ReviewStamp } from "@/components/help/review-stamp";
import { brand } from "@/config/brand.config";
import { COUNTRY_RELATED } from "@/content/help-seo";
import { getDb } from "@/db";
import { describeServices, isUnified, SERVICE_LABELS, telHref } from "@/lib/help";
import { countryHelpText, countryInText, pageMetadata } from "@/lib/seo";
import { getCurrentUser } from "@/server/auth";
import { getCountryHelp } from "@/server/help/service";
import { RouteTicket } from "@/components/routes/route-ticket";
import { env } from "@/env";
import { listRoutes } from "@/server/routes/service";

const load = cache((code: string) => getCountryHelp(getDb(), code));

export async function generateMetadata(
  props: PageProps<"/help/countries/[code]">,
): Promise<Metadata> {
  const { code } = await props.params;
  await io();
  const data = await load(code);
  if (!data) return { title: "Country not found", robots: { index: false } };
  return {
    ...pageMetadata({
      ...countryHelpText(data.country.name, data.numbers),
      path: `/help/countries/${data.country.code.toLowerCase()}`,
    }),
    // Pages without reviewed information aren't worth indexing.
    robots: data.numbers.length || data.links.length ? undefined : { index: false },
  };
}

export default function CountryHelpPage(props: PageProps<"/help/countries/[code]">) {
  return (
    <Suspense fallback={<div className="min-h-[60vh] bg-navy" aria-busy="true" />}>
      <CountryHelp params={props.params} />
    </Suspense>
  );
}

async function CountryHelp({ params }: { params: PageProps<"/help/countries/[code]">["params"] }) {
  const { code } = await params;
  await io();
  const [data, viewer, allRoutes] = await Promise.all([
    load(code),
    getCurrentUser(),
    listRoutes(getDb(), { includeDemo: env.APP_ENV !== "production" }),
  ]);
  if (!data) notFound();
  const now = new Date();
  const { country, numbers, links, worldwide } = data;
  const place = countryInText(country.name);

  return (
    <>
      <div className="relative overflow-hidden bg-navy text-white">
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-[radial-gradient(ellipse_at_top_right,rgba(56,163,224,0.28),transparent_60%)]"
        />
        <div className="relative mx-auto max-w-5xl px-4 py-12 sm:px-6 sm:py-16 lg:px-8">
          <Link
            href="/help"
            className="inline-flex items-center gap-1.5 text-sm text-white/75 hover:text-white"
          >
            <ArrowLeftIcon className="size-4" aria-hidden="true" /> Travel Help Centre
          </Link>
          <h1 className="mt-4 text-3xl font-bold sm:text-5xl">Emergency help in {place}</h1>
          <p className="mt-4 max-w-2xl text-lg leading-8 text-white/75">
            If someone is in danger, call the local emergency number now. {brand.name} doesn’t
            dispatch emergency services: contact the local authorities directly.
          </p>
        </div>
      </div>

      <div className="mx-auto max-w-5xl space-y-12 px-4 py-10 sm:px-6 sm:py-14 lg:px-8">
        <section aria-labelledby="numbers-title" className="space-y-4">
          <div className="flex flex-wrap items-end justify-between gap-2">
            <h2 id="numbers-title" className="text-2xl font-semibold text-navy">
              Emergency numbers
            </h2>
            <OfflineReady label={numbers.length ? `${place}’s numbers` : "this page"} />
          </div>

          {numbers.length === 0 ? (
            <div className="rounded-3xl border border-amber-300 bg-amber-50 p-6 text-amber-950">
              <p className="font-semibold">
                We haven’t verified emergency numbers for {place} yet.
              </p>
              <p className="mt-2 text-sm leading-6">
                We only show numbers that someone has checked against an official source. Before you
                travel, find the number on your own government’s travel advice for {country.name}{" "}
                {links.length + worldwide.length > 0 && "(links below) "}or on the official website
                of {country.name}’s government.
              </p>
            </div>
          ) : (
            <ul className="grid gap-4 sm:grid-cols-2">
              {numbers.map((n) => (
                <li
                  key={n.id}
                  className="flex flex-col gap-3 rounded-3xl border border-destructive/20 bg-white p-5 shadow-xs sm:p-6"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="text-sm font-medium text-muted-foreground">
                        {n.services.length === 1
                          ? SERVICE_LABELS[n.services[0]]
                          : describeServices(n.services)}
                      </p>
                      <a
                        href={telHref(n.number)}
                        className="mt-1 block text-4xl font-bold tracking-tight text-navy tabular-nums hover:text-destructive"
                        aria-label={`Call ${n.number}: ${describeServices(n.services)} in ${country.name}`}
                      >
                        {n.number}
                      </a>
                    </div>
                    <a
                      href={telHref(n.number)}
                      className="inline-flex size-12 shrink-0 items-center justify-center rounded-full bg-destructive text-white transition-transform hover:scale-105"
                      aria-hidden="true"
                      tabIndex={-1}
                    >
                      <PhoneIcon className="size-5" />
                    </a>
                  </div>
                  {isUnified(n.services) && (
                    <p className="w-fit rounded-full bg-sky-mist px-3 py-1 text-sm font-medium text-navy">
                      One number for all of these services
                    </p>
                  )}
                  {n.label && <p className="text-sm text-foreground/80">{n.label}</p>}
                  {n.notes && (
                    <p className="flex gap-2 rounded-xl bg-amber-50 p-3 text-sm text-amber-950">
                      <ShieldAlertIcon className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                      {n.notes}
                    </p>
                  )}
                  <div className="mt-auto space-y-1 border-t pt-3">
                    <p className="text-xs text-muted-foreground">
                      Applies in {place}. Source:{" "}
                      <a
                        href={n.sourceUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-0.5 font-medium text-navy underline underline-offset-2"
                      >
                        {n.sourceName}
                        <ExternalLinkIcon className="size-3" aria-hidden="true" />
                      </a>
                    </p>
                    <ReviewStamp lastReviewedAt={n.lastReviewedAt} now={now} />
                  </div>
                </li>
              ))}
            </ul>
          )}
          <p className="text-sm text-muted-foreground">
            Numbers can differ by region and change over time. If a number doesn’t work, ask a local
            person, your hotel or airport staff, or try the official source.
          </p>
        </section>

        {links.length > 0 && (
          <section aria-labelledby="links-title" className="space-y-4">
            <h2 id="links-title" className="text-2xl font-semibold text-navy">
              Official information for {place}
            </h2>
            <HelpLinkList links={links} now={now} />
          </section>
        )}

        {worldwide.length > 0 && (
          <section aria-labelledby="world-title" className="space-y-4">
            <h2 id="world-title" className="text-2xl font-semibold text-navy">
              Your own government’s help abroad
            </h2>
            <p className="text-sm text-muted-foreground">
              Your embassy or consulate can help with lost passports, arrests, hospital stays and
              contacting family. Find it through your own government’s website.
            </p>
            <HelpLinkList links={worldwide} now={now} />
          </section>
        )}

        {routes(allRoutes, data.country.code).length > 0 && (
          <section aria-labelledby="routes-title" className="space-y-4">
            <h2 id="routes-title" className="text-2xl font-semibold text-navy">
              Travelling to or from {place}
            </h2>
            <ul className="grid gap-4 sm:grid-cols-2">
              {routes(allRoutes, data.country.code).map((r) => (
                <li key={r.path}>
                  <RouteTicket route={r} />
                </li>
              ))}
            </ul>
          </section>
        )}

        <RelatedGuides slugs={COUNTRY_RELATED} />

        <section className="space-y-4 rounded-3xl bg-muted p-6 sm:p-8">
          <p className="text-sm text-muted-foreground">
            General information, not medical, legal or immigration advice. Read{" "}
            <Link href="/help/in-an-emergency" className="font-medium text-navy underline">
              what to do in an emergency abroad
            </Link>
            .
          </p>
          <ReportOutdated
            page={{ targetType: "country", countryCode: country.code }}
            entries={[
              ...numbers.map((n) => ({
                value: `emergency_number:${n.id}`,
                label: `The number ${n.number} (${describeServices(n.services).toLowerCase()})`,
              })),
              ...links.map((l) => ({ value: `link:${l.id}`, label: `Link: ${l.title}` })),
            ]}
            signedIn={Boolean(viewer)}
          />
        </section>
      </div>
    </>
  );
}

/** Route pages that arrive in or leave from this country, arrivals first. */
function routes(all: Awaited<ReturnType<typeof listRoutes>>, code: string) {
  return [
    ...all.filter((r) => r.to.code === code),
    ...all.filter((r) => r.from.code === code),
  ].slice(0, 4);
}
