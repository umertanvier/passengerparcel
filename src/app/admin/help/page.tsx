import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { io } from "next/cache";
import { ExternalLinkIcon } from "lucide-react";
import { PageSkeleton } from "@/components/dashboard/page-skeleton";
import { ActionForm } from "@/components/admin/action-form";
import { HelpEntryForm } from "@/components/admin/help-entry-form";
import {
  Empty,
  PageHeader,
  Pill,
  Section,
  StatCard,
  dateOnly,
  dateTime,
} from "@/components/admin/ui";
import { getDb } from "@/db";
import { describeServices, isStale, LINK_CATEGORY_LABELS, REVIEW_INTERVAL_DAYS } from "@/lib/help";
import { requireStaff } from "@/server/admin/guard";
import { getHelpAdminData, listAllCountries, type HelpEntryKind } from "@/server/help/service";
import {
  confirmEntryAction,
  deleteEntryAction,
  resolveFeedbackAction,
  saveLinkAction,
  saveNumberAction,
  unpublishEntryAction,
} from "./actions";

export const metadata: Metadata = { title: "Travel Help" };

export default function AdminHelpPage(props: PageProps<"/admin/help">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <AdminHelp searchParams={props.searchParams} />
    </Suspense>
  );
}

type Entry = {
  id: string;
  status: "draft" | "published";
  lastReviewedAt: Date | null;
  reviewedBy: string | null;
};

function StatusPill({ e, now }: { e: Entry; now: Date }) {
  if (e.status === "draft") return <Pill tone="warn">Draft: not public</Pill>;
  if (isStale(e.lastReviewedAt, now)) return <Pill tone="danger">Due for review</Pill>;
  return <Pill tone="ok">Published</Pill>;
}

function Reviewed({ e }: { e: Entry }) {
  return (
    <p className="text-xs text-muted-foreground">
      {e.lastReviewedAt
        ? `Last checked ${dateOnly.format(e.lastReviewedAt)}${e.reviewedBy ? ` by ${e.reviewedBy}` : ""}`
        : "Never checked"}
    </p>
  );
}

/** Review, unpublish and delete buttons shared by numbers, links and articles. */
function EntryActions({
  kind,
  e,
  sourceLabel,
}: {
  kind: HelpEntryKind;
  e: Entry;
  sourceLabel: string;
}) {
  return (
    <>
      <ActionForm
        label={e.status === "draft" ? "Check and publish" : "Update verification date"}
        variant={e.status === "draft" ? "default" : "outline"}
        action={confirmEntryAction.bind(null, kind, e.id)}
        reason="none"
        submitLabel={e.status === "draft" ? "Publish" : "Set to today"}
        description={`Open ${sourceLabel}, compare it with this entry, then confirm.`}
      >
        <label className="flex items-start gap-2 text-sm text-navy">
          <input type="checkbox" name="checked" className="mt-1" />
          I’ve checked this against the official source today and it’s correct.
        </label>
      </ActionForm>
      {e.status === "published" && (
        <ActionForm
          label="Unpublish"
          action={unpublishEntryAction.bind(null, kind, e.id)}
          reasonPlaceholder="e.g. Number no longer listed on the source"
        />
      )}
      <ActionForm
        label="Delete"
        variant="ghost"
        action={deleteEntryAction.bind(null, kind, e.id)}
        reasonPlaceholder="e.g. Duplicate entry"
        description="This can’t be undone. The audit log keeps a record."
      />
    </>
  );
}

async function AdminHelp({
  searchParams,
}: {
  searchParams: PageProps<"/admin/help">["searchParams"];
}) {
  await requireStaff("/admin/help", "help:edit");
  const sp = await searchParams;
  const filter = typeof sp.country === "string" ? sp.country : null;
  await io();
  const now = new Date();
  const db = getDb();
  const [data, countries] = await Promise.all([
    getHelpAdminData(db, { country: filter, now }),
    listAllCountries(db),
  ]);
  const s = data.summary;
  const filterCode = filter && /^[A-Za-z]{2}$/.test(filter) ? filter.toUpperCase() : null;
  const filterName =
    filter === "world" ? "Worldwide" : countries.find((c) => c.code === filterCode)?.name;
  const months = Math.round(REVIEW_INTERVAL_DAYS / 30);

  return (
    <div className="space-y-12">
      <PageHeader
        title="Travel Help"
        description={`Nothing is public until someone checks it against its official source. Published entries show that date, and are flagged for review after ${months} months.`}
      >
        <Link href="/help" className="text-sm font-medium text-navy underline">
          View the Help Centre
        </Link>
      </PageHeader>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <StatCard
          label="Numbers to check"
          value={s.numbersToReview}
          hint={`${s.publishedNumbers} published`}
          href="#numbers"
        />
        <StatCard label="Links to check" value={s.linksToReview} href="#links" />
        <StatCard label="Articles to check" value={s.articlesToReview} href="#articles" />
        <StatCard label="Outdated-info reports" value={s.openFeedback} href="#feedback" />
      </div>

      <section id="feedback" className="scroll-mt-24">
        <Section
          title={`Outdated-info reports (${data.feedback.length})`}
          description="From visitors, oldest first. Check the source, fix the entry, then mark the report fixed."
        >
          {data.feedback.length === 0 ? (
            <Empty>No open reports.</Empty>
          ) : (
            <ul className="space-y-3">
              {data.feedback.map((f) => (
                <li key={f.id} className="space-y-2 rounded-2xl border bg-white p-4">
                  <p className="text-sm font-medium text-navy">{f.targetLabel}</p>
                  <p className="rounded-xl bg-muted/50 p-3 text-sm whitespace-pre-line">
                    {f.message}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {dateTime.format(f.createdAt)} ·{" "}
                    {f.reporterId
                      ? "from a signed-in user"
                      : f.reporterEmail
                        ? `reply to ${f.reporterEmail}`
                        : "from a signed-out visitor"}
                  </p>
                  <div className="flex flex-wrap items-start gap-2">
                    {f.countryCode && (
                      <Link
                        href={`/admin/help?country=${f.countryCode}#numbers`}
                        className="inline-flex h-8 items-center rounded-lg border px-3 text-sm font-medium hover:bg-muted"
                      >
                        Show entries
                      </Link>
                    )}
                    <ActionForm
                      label="Mark fixed"
                      action={resolveFeedbackAction.bind(null, f.id, "actioned")}
                      reason="optional"
                      reasonLabel="Note (kept in the audit log)"
                    />
                    <ActionForm
                      label="Dismiss"
                      variant="ghost"
                      action={resolveFeedbackAction.bind(null, f.id, "dismissed")}
                      reason="optional"
                      reasonLabel="Note (kept in the audit log)"
                      reasonPlaceholder="e.g. Checked the source: still correct"
                    />
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Section>
      </section>

      <form method="get" className="flex flex-wrap items-end gap-2 rounded-2xl border bg-white p-4">
        <div className="space-y-1">
          <label htmlFor="country-filter" className="text-xs font-medium text-navy">
            Show numbers and links for
          </label>
          <select
            id="country-filter"
            name="country"
            defaultValue={filterCode ?? filter ?? ""}
            className="h-9 rounded-xl border border-input bg-white px-3 text-sm"
          >
            <option value="">All countries</option>
            <option value="world">Worldwide links only</option>
            {countries.map((c) => (
              <option key={c.code} value={c.code}>
                {c.name}
              </option>
            ))}
          </select>
        </div>
        <button
          type="submit"
          className="h-9 rounded-xl bg-navy px-4 text-sm font-medium text-white hover:bg-navy/90"
        >
          Show
        </button>
        {filterName && (
          <Link
            href="/admin/help"
            className="h-9 px-2 text-sm leading-9 text-muted-foreground underline"
          >
            Clear ({filterName})
          </Link>
        )}
        {filterCode && (
          <Link
            href={`/help/countries/${filterCode.toLowerCase()}`}
            className="ml-auto text-sm font-medium text-navy underline"
          >
            View public page
          </Link>
        )}
      </form>

      {filter !== "world" && (
        <section id="numbers" className="scroll-mt-24">
          <Section
            title={`Emergency numbers (${data.numbers.length})`}
            description="Only numbers from official sources. To add a country, add its first number: every country is in the list. Countries without a published number say “not verified” to visitors."
          >
            <HelpEntryForm
              kind="number"
              buttonLabel="Add a number"
              buttonVariant="default"
              countries={countries}
              defaultCountry={filterCode ?? undefined}
              action={saveNumberAction.bind(null, null)}
            />
            {data.numbers.length === 0 ? (
              <Empty>No numbers{filterName ? ` for ${filterName}` : ""} yet.</Empty>
            ) : (
              <ul className="divide-y rounded-2xl border bg-white">
                {data.numbers.map((n) => (
                  <li key={n.id} className="space-y-2 p-4">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm text-muted-foreground">{n.countryName}</span>
                      <span className="text-xl font-bold text-navy tabular-nums">{n.number}</span>
                      <span className="text-sm text-navy">{describeServices(n.services)}</span>
                      <StatusPill e={n} now={now} />
                    </div>
                    {n.label && <p className="text-sm">{n.label}</p>}
                    {n.notes && <p className="text-sm text-amber-900">Warning shown: {n.notes}</p>}
                    <a
                      href={n.sourceUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-xs font-medium text-navy underline"
                    >
                      Source: {n.sourceName}{" "}
                      <ExternalLinkIcon className="size-3" aria-hidden="true" />
                    </a>
                    <Reviewed e={n} />
                    <div className="flex flex-wrap items-start gap-2">
                      <EntryActions kind="number" e={n} sourceLabel="the source" />
                      <HelpEntryForm
                        kind="number"
                        buttonLabel="Edit"
                        buttonVariant="ghost"
                        countries={countries}
                        initial={n}
                        action={saveNumberAction.bind(null, n.id)}
                      />
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </Section>
        </section>
      )}

      <section id="links" className="scroll-mt-24">
        <Section
          title={`Official links (${data.links.length})`}
          description="Government travel advice, entry rules, customs, embassies, airports and airlines. Worldwide links show on every country page."
        >
          <HelpEntryForm
            kind="link"
            buttonLabel="Add a link"
            buttonVariant="default"
            countries={countries}
            defaultCountry={filterCode ?? undefined}
            action={saveLinkAction.bind(null, null)}
          />
          {data.links.length === 0 ? (
            <Empty>No links{filterName ? ` for ${filterName}` : ""} yet.</Empty>
          ) : (
            <ul className="divide-y rounded-2xl border bg-white">
              {data.links.map((l) => (
                <li key={l.id} className="space-y-2 p-4">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm text-muted-foreground">
                      {l.countryName ?? "Worldwide"} · {LINK_CATEGORY_LABELS[l.category]}
                    </span>
                    <StatusPill e={l} now={now} />
                  </div>
                  <a
                    href={l.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 font-medium text-navy underline"
                  >
                    {l.title} <ExternalLinkIcon className="size-3.5" aria-hidden="true" />
                  </a>
                  <p className="text-xs break-all text-muted-foreground">{l.url}</p>
                  {l.description && <p className="text-sm">{l.description}</p>}
                  <Reviewed e={l} />
                  <div className="flex flex-wrap items-start gap-2">
                    <EntryActions kind="link" e={l} sourceLabel="the link" />
                    <HelpEntryForm
                      kind="link"
                      buttonLabel="Edit"
                      buttonVariant="ghost"
                      countries={countries}
                      initial={l}
                      action={saveLinkAction.bind(null, l.id)}
                    />
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Section>
      </section>

      <section id="articles" className="scroll-mt-24">
        <Section
          title={`Articles (${data.articles.length})`}
          description="General guidance and checklists. Keep them general: no phone numbers or country-specific rules (those go in numbers and links)."
        >
          <Link
            href="/admin/help/articles/new"
            className="inline-flex h-8 items-center rounded-lg bg-navy px-3 text-sm font-medium text-white hover:bg-navy/90"
          >
            New article
          </Link>
          {data.articles.length === 0 ? (
            <Empty>No articles yet.</Empty>
          ) : (
            <ul className="divide-y rounded-2xl border bg-white">
              {data.articles.map((a) => (
                <li key={a.id} className="flex flex-wrap items-center justify-between gap-3 p-4">
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <Link
                        href={`/admin/help/articles/${a.id}`}
                        className="font-medium text-navy underline"
                      >
                        {a.title}
                      </Link>
                      {a.status === "draft" ? (
                        <Pill tone="warn">Draft: not public</Pill>
                      ) : isStale(a.lastReviewedAt, now) ? (
                        <Pill tone="danger">
                          {a.lastReviewedAt ? "Due for review" : "Not reviewed yet"}
                        </Pill>
                      ) : (
                        <Pill tone="ok">Published</Pill>
                      )}
                    </div>
                    <p className="text-xs text-muted-foreground">
                      /help/{a.slug} · updated {dateOnly.format(a.updatedAt)}
                      {a.lastReviewedAt ? ` · checked ${dateOnly.format(a.lastReviewedAt)}` : ""}
                    </p>
                  </div>
                  <Link
                    href={`/admin/help/articles/${a.id}`}
                    className="inline-flex h-8 items-center rounded-lg border px-3 text-sm font-medium hover:bg-muted"
                  >
                    Edit
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Section>
      </section>
    </div>
  );
}
