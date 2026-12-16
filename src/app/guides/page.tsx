import type { Metadata } from "next";
import Link from "next/link";
import { PageHero } from "@/components/marketing/page-hero";
import { Section } from "@/components/marketing/section";
import { JsonLd } from "@/components/seo/json-ld";
import { GUIDES_PATH, guideList, routeList, type GuideInfo } from "@/content/guides";
import { pageMetadata } from "@/lib/seo";
import { breadcrumbs } from "@/lib/structured-data";

export const metadata: Metadata = pageMetadata({
  title: "Guides to sending items and sharing luggage space",
  description:
    "Plain-English guides with official sources: airline rules on carrying items for others, Pakistan customs allowances, selling spare luggage space and route options.",
  path: GUIDES_PATH,
});

export default function GuidesPage() {
  return (
    <>
      <JsonLd data={breadcrumbs([{ name: "Guides", path: GUIDES_PATH }])} />
      <PageHero
        eyebrow="Guides"
        title="Before you send it or carry it"
        description="Rules and options in plain English. Every guide links to its sources and shows the day we checked them."
      />
      <Section>
        <GuideCards title="Rules and how-tos" items={guideList} />
        <div className="mt-14">
          <GuideCards title="Route by route" items={routeList} />
        </div>
        <p className="mt-12 max-w-2xl leading-7 text-muted-foreground">
          Looking for emergency numbers, lost baggage or travel documents? See the{" "}
          <Link
            href="/help"
            className="font-medium text-navy underline decoration-sky underline-offset-4"
          >
            Travel Help Centre
          </Link>
          .
        </p>
      </Section>
    </>
  );
}

function GuideCards({ title, items }: { title: string; items: readonly GuideInfo[] }) {
  return (
    <>
      <h2 className="text-2xl font-semibold text-navy">{title}</h2>
      <ul className="mt-6 grid gap-5 md:grid-cols-2 lg:grid-cols-3">
        {items.map((g) => (
          <li key={g.path}>
            <Link
              href={g.path}
              className="block h-full rounded-3xl border bg-card p-6 transition-colors hover:border-sky hover:bg-sky-mist/50"
            >
              <h3 className="text-lg font-semibold text-navy">{g.heading}</h3>
              <p className="mt-2 text-sm leading-6 text-muted-foreground">{g.description}</p>
            </Link>
          </li>
        ))}
      </ul>
    </>
  );
}
