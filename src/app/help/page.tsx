import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { io } from "next/cache";
import {
  ArrowRightIcon,
  BookOpenIcon,
  BriefcaseIcon,
  ClipboardCheckIcon,
  FileTextIcon,
  type LucideIcon,
  PackageCheckIcon,
  PhoneCallIcon,
  PlaneIcon,
  ScaleIcon,
  ShieldCheckIcon,
  ShieldPlusIcon,
} from "lucide-react";
import { CountryPicker } from "@/components/help/country-picker";
import { HelpLinkList } from "@/components/help/help-link-list";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { OfflineReady } from "@/components/help/offline-ready";
import { brand } from "@/config/brand.config";
import { getDb } from "@/db";
import { REVIEW_INTERVAL_DAYS } from "@/lib/help";
import {
  listAllCountries,
  listHelpCountries,
  listPublishedArticles,
  listWorldwideLinks,
} from "@/server/help/service";

export const metadata: Metadata = {
  title: "Travel Help Centre",
  description:
    "Free travel help: emergency numbers by country with official sources, checklists, lost baggage, travel insurance and more.",
};

const ARTICLE_ICONS: Record<string, LucideIcon> = {
  "in-an-emergency": PhoneCallIcon,
  "pre-flight-checklist": ClipboardCheckIcon,
  "travel-document-checklist": FileTextIcon,
  "lost-or-delayed-baggage": BriefcaseIcon,
  "airline-and-airport-help": PlaneIcon,
  "travel-safety": ShieldCheckIcon,
  "carrying-items-for-others": PackageCheckIcon,
  "entry-customs-and-travel-advice": ScaleIcon,
  "travel-insurance": ShieldPlusIcon,
};

export default function HelpPage() {
  return (
    <>
      <div className="relative overflow-hidden bg-navy text-white">
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-[radial-gradient(ellipse_at_top_right,rgba(56,163,224,0.28),transparent_60%)]"
        />
        <div className="relative mx-auto max-w-7xl px-4 py-14 sm:px-6 sm:py-20 lg:px-8">
          <p className="mb-3 text-sm font-semibold tracking-wide text-sky uppercase">
            Travel Help Centre
          </p>
          <h1 className="max-w-3xl text-4xl font-bold sm:text-5xl">
            Practical help for every journey
          </h1>
          <p className="mt-5 max-w-2xl text-lg leading-8 text-white/75">
            Free for everyone, no account needed. General information, not medical, legal or
            immigration advice.
          </p>
          <div
            id="countries"
            className="mt-8 max-w-3xl scroll-mt-24 rounded-3xl border border-white/15 bg-white/5 p-5 sm:p-6"
          >
            <p className="flex items-center gap-2 font-semibold">
              <PhoneCallIcon className="size-5 text-sky" aria-hidden="true" />
              Emergency numbers by country
            </p>
            <p className="mt-1 text-sm text-white/70">
              In an emergency, call the local emergency number. {brand.name} doesn’t dispatch
              emergency services.
            </p>
            <div className="mt-4">
              <Suspense fallback={<div className="h-11 rounded-xl bg-white/10" />}>
                <Countries />
              </Suspense>
            </div>
          </div>
        </div>
      </div>

      <Suspense fallback={<div className="min-h-[40vh]" aria-busy="true" />}>
        <HelpContent />
      </Suspense>
    </>
  );
}

async function Countries() {
  await io();
  const db = getDb();
  const [reviewed, all] = await Promise.all([listHelpCountries(db), listAllCountries(db)]);
  return (
    <div className="space-y-4">
      <CountryPicker reviewed={reviewed} all={all} />
      {reviewed.length > 0 && (
        <ul className="flex flex-wrap gap-2" aria-label="Countries with reviewed information">
          {reviewed.map((c) => (
            <li key={c.code}>
              <Link
                href={`/help/countries/${c.code.toLowerCase()}`}
                className="inline-block rounded-full border border-white/20 bg-white/5 px-3 py-1 text-sm text-white/85 transition-colors hover:bg-white/15 hover:text-white"
              >
                {c.name}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

async function HelpContent() {
  await io();
  const db = getDb();
  const [articles, worldwide] = await Promise.all([
    listPublishedArticles(db),
    listWorldwideLinks(db),
  ]);
  const now = new Date();
  return (
    <div className="mx-auto max-w-7xl space-y-16 px-4 py-14 sm:px-6 sm:py-20 lg:px-8">
      {articles.length > 0 && (
        <section aria-labelledby="guides-title" className="space-y-6">
          <h2 id="guides-title" className="text-2xl font-semibold text-navy sm:text-3xl">
            Guides and checklists
          </h2>
          <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {articles.map((a) => {
              const Icon = ARTICLE_ICONS[a.slug] ?? BookOpenIcon;
              return (
                <li key={a.id}>
                  <Link
                    href={`/help/${a.slug}`}
                    className="group flex h-full flex-col rounded-3xl border bg-card p-6 transition-shadow hover:shadow-md"
                  >
                    <span className="inline-flex size-11 items-center justify-center rounded-xl bg-sky-mist text-navy">
                      <Icon className="size-5" aria-hidden="true" />
                    </span>
                    <span className="mt-4 text-lg font-semibold text-navy">{a.title}</span>
                    <span className="mt-1 flex-1 text-sm leading-6 text-muted-foreground">
                      {a.summary}
                    </span>
                    <span className="mt-4 inline-flex items-center gap-1 text-sm font-medium text-navy">
                      Read{" "}
                      <ArrowRightIcon
                        className="size-4 transition-transform group-hover:translate-x-0.5"
                        aria-hidden="true"
                      />
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      <section id="embassy-help" aria-labelledby="world-title" className="scroll-mt-24 space-y-6">
        <div>
          <h2 id="world-title" className="text-2xl font-semibold text-navy sm:text-3xl">
            Travel advice and embassy help
          </h2>
          <p className="mt-2 max-w-2xl text-muted-foreground">
            {worldwide.length > 0
              ? "Official government services for travellers. Use the one for your nationality."
              : "Your own country’s embassy or consulate can help with lost passports, arrests, hospital stays and contacting family. Its foreign ministry website lists every embassy abroad."}
          </p>
        </div>
        {worldwide.length > 0 ? (
          <HelpLinkList links={worldwide} now={now} />
        ) : (
          <div className="flex flex-wrap gap-3">
            <Link
              href="/help/in-an-emergency"
              className={cn(buttonVariants({ variant: "outline" }), "rounded-xl")}
            >
              What to do in an emergency abroad
            </Link>
            <Link
              href="#countries"
              className={cn(buttonVariants({ variant: "outline" }), "rounded-xl")}
            >
              Help for the country you’re in
            </Link>
          </div>
        )}
      </section>

      <section className="grid gap-6 rounded-3xl bg-muted p-6 sm:p-8 lg:grid-cols-[2fr_1fr]">
        <div className="space-y-2 text-sm leading-6 text-muted-foreground">
          <h2 className="text-lg font-semibold text-navy">How we check this information</h2>
          <p>
            Every emergency number and official link shows the source it came from and the date a
            member of our team last checked it. We aim to re-check everything at least every{" "}
            {Math.round(REVIEW_INTERVAL_DAYS / 30)} months, and only publish numbers from official
            government, embassy or emergency-service sources.
          </p>
          <p>
            Spotted something wrong? Use “Report outdated information” on the page, or{" "}
            <Link href="/contact#outdated" className="font-medium text-navy underline">
              contact us
            </Link>
            .
          </p>
        </div>
        <div className="self-end">
          <OfflineReady label="the Help Centre" />
        </div>
      </section>
    </div>
  );
}
