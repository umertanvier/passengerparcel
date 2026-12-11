import type { Metadata } from "next";
import { cache, Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { io } from "next/cache";
import { ArrowLeftIcon } from "lucide-react";
import { HelpMarkdown } from "@/components/help/help-markdown";
import { OfflineReady } from "@/components/help/offline-ready";
import { ReportOutdated } from "@/components/help/report-outdated";
import { reviewDate } from "@/components/help/review-stamp";
import { getDb } from "@/db";
import { getCurrentUser } from "@/server/auth";
import { getPublishedArticle } from "@/server/help/service";

const SLUG = /^[a-z0-9-]{1,60}$/;
const load = cache((slug: string) => (SLUG.test(slug) ? getPublishedArticle(getDb(), slug) : null));

export async function generateMetadata(props: PageProps<"/help/[slug]">): Promise<Metadata> {
  const { slug } = await props.params;
  await io();
  const a = await load(slug);
  if (!a) return { title: "Page not found", robots: { index: false } };
  return {
    title: a.title,
    description: a.summary,
    alternates: { canonical: `/help/${a.slug}` },
  };
}

export default function HelpArticlePage(props: PageProps<"/help/[slug]">) {
  return (
    <Suspense fallback={<div className="min-h-[50vh] bg-navy" aria-busy="true" />}>
      <Article params={props.params} />
    </Suspense>
  );
}

async function Article({ params }: { params: PageProps<"/help/[slug]">["params"] }) {
  const { slug } = await params;
  await io();
  const [a, viewer] = await Promise.all([load(slug), getCurrentUser()]);
  if (!a) notFound();
  return (
    <>
      <div className="bg-navy text-white">
        <div className="mx-auto max-w-3xl px-4 py-12 sm:px-6 sm:py-16">
          <Link
            href="/help"
            className="inline-flex items-center gap-1.5 text-sm text-white/75 hover:text-white"
          >
            <ArrowLeftIcon className="size-4" aria-hidden="true" /> Travel Help Centre
          </Link>
          <h1 className="mt-4 text-3xl font-bold sm:text-4xl">{a.title}</h1>
          <p className="mt-3 text-lg leading-8 text-white/75">{a.summary}</p>
        </div>
      </div>
      <article className="mx-auto max-w-3xl space-y-10 px-4 py-10 sm:px-6 sm:py-14">
        <HelpMarkdown source={a.body} />
        <div className="space-y-4 rounded-3xl bg-muted p-6 text-sm text-muted-foreground">
          <p>
            General information, not medical, legal or immigration advice. Last updated{" "}
            {reviewDate(a.updatedAt)}.
          </p>
          <OfflineReady label="this guide" />
          <ReportOutdated
            page={{ targetType: "article", targetId: a.id }}
            signedIn={Boolean(viewer)}
          />
        </div>
      </article>
    </>
  );
}
