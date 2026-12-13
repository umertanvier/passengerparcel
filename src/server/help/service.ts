import { and, asc, count, eq, gte, isNull, lt, or, sql } from "drizzle-orm";
import { z } from "zod";
import type { Database } from "@/db/create-db";
import {
  country,
  emergencyNumber,
  helpArticle,
  helpFeedback,
  helpLink,
  platformSetting,
} from "@/db/schema";
import {
  cleanPhoneNumber,
  EMERGENCY_SERVICES,
  LINK_CATEGORIES,
  REVIEW_INTERVAL_DAYS,
  URGENT_SERVICES,
  validateHttpsUrl,
  validatePhoneNumber,
  validateSlug,
  type EmergencyService,
} from "@/lib/help";
import { hasPermission } from "@/server/auth/permissions";
import type { ActionResult } from "@/server/listings/service";
import { audit, type Staff } from "@/server/moderation/service";
import { VERIFIED_NUMBERS, VERIFIED_ON } from "./emergency-numbers";
import { STARTER_ARTICLES, STARTER_LINKS } from "./starter-content";

const DAY = 86_400_000;
export const MAX_FEEDBACK_PER_DAY = 10;

const fail = (formError: string) => ({ ok: false as const, formError });
const fieldFail = (fieldErrors: Record<string, string>) => ({ ok: false as const, fieldErrors });

function fieldErrorsOf(error: z.ZodError) {
  const out: Record<string, string> = {};
  for (const issue of error.issues) out[String(issue.path[0])] ??= issue.message;
  return out;
}

function denied(staff: Staff) {
  return hasPermission(staff.role, "help:edit")
    ? null
    : fail("You don’t have permission to do that.");
}

/* ------------------------------------------------------------------ */
/* Public                                                               */
/* ------------------------------------------------------------------ */

const published = {
  number: eq(emergencyNumber.status, "published"),
  link: eq(helpLink.status, "published"),
};

/** Countries that have at least one published number or link, A–Z. */
export async function listHelpCountries(db: Database) {
  // Outer columns are written out in full: inside a correlated subquery an
  // unqualified name would bind to the inner table.
  const numbers = sql<number>`(select count(*)::int from "emergency_number" e where e.country_code = "country"."code" and e.status = 'published')`;
  const links = sql<number>`(select count(*)::int from "help_link" h where h.country_code = "country"."code" and h.status = 'published')`;
  const rows = await db
    .select({ code: country.code, name: country.name, numbers, links })
    .from(country)
    .where(sql`${numbers} > 0 or ${links} > 0`)
    .orderBy(asc(country.name));
  return rows;
}

export async function listAllCountries(db: Database) {
  return db.select({ code: country.code, name: country.name }).from(country).orderBy(country.name);
}

/** Everything a country page shows. Null if the country code doesn't exist. */
export async function getCountryHelp(db: Database, code: string) {
  const cc = code.toUpperCase();
  if (!/^[A-Z]{2}$/.test(cc)) return null;
  const [c] = await db
    .select({ code: country.code, name: country.name })
    .from(country)
    .where(eq(country.code, cc));
  if (!c) return null;
  const [numbers, links, worldwide] = await Promise.all([
    db
      .select()
      .from(emergencyNumber)
      .where(and(eq(emergencyNumber.countryCode, cc), published.number))
      .orderBy(asc(emergencyNumber.sortOrder), asc(emergencyNumber.createdAt)),
    db
      .select()
      .from(helpLink)
      .where(and(eq(helpLink.countryCode, cc), published.link))
      .orderBy(asc(helpLink.sortOrder), asc(helpLink.createdAt)),
    listWorldwideLinks(db),
  ]);
  return { country: c, numbers, links, worldwide };
}

export async function listWorldwideLinks(db: Database) {
  return db
    .select()
    .from(helpLink)
    .where(and(isNull(helpLink.countryCode), published.link))
    .orderBy(asc(helpLink.sortOrder), asc(helpLink.createdAt));
}

/**
 * The main emergency number for a country (one that covers police, ambulance or
 * fire), for the "trip-aware" panel on listing pages. Null if none is published.
 */
export async function getMainEmergencyNumber(db: Database, code: string) {
  const rows = await db
    .select({
      number: emergencyNumber.number,
      services: emergencyNumber.services,
      lastReviewedAt: emergencyNumber.lastReviewedAt,
    })
    .from(emergencyNumber)
    .where(and(eq(emergencyNumber.countryCode, code.toUpperCase()), published.number))
    .orderBy(asc(emergencyNumber.sortOrder), asc(emergencyNumber.createdAt));
  const urgent = (s: EmergencyService[]) => s.filter((x) => URGENT_SERVICES.includes(x)).length;
  return (
    rows
      .filter((r) => urgent(r.services) > 0)
      .sort((a, b) => urgent(b.services) - urgent(a.services))[0] ?? null
  );
}

export async function listPublishedArticles(db: Database) {
  return db
    .select({
      id: helpArticle.id,
      slug: helpArticle.slug,
      title: helpArticle.title,
      summary: helpArticle.summary,
      body: helpArticle.body,
      updatedAt: helpArticle.updatedAt,
    })
    .from(helpArticle)
    .where(eq(helpArticle.status, "published"))
    .orderBy(asc(helpArticle.sortOrder), asc(helpArticle.title));
}

export async function getPublishedArticle(db: Database, slug: string) {
  const [a] = await db
    .select()
    .from(helpArticle)
    .where(and(eq(helpArticle.slug, slug), eq(helpArticle.status, "published")));
  return a ?? null;
}

/* ------------------------------------------------------------------ */
/* Report outdated information                                          */
/* ------------------------------------------------------------------ */

const feedbackInput = z.object({
  targetType: z.enum(["country", "emergency_number", "link", "article"]),
  targetId: z.string().trim().max(64).optional(),
  countryCode: z.string().trim().toUpperCase().length(2).optional(),
  message: z
    .string()
    .trim()
    .min(10, "Tell us what’s wrong, in a sentence or two.")
    .max(1000, "Keep it under 1,000 characters."),
  reporterEmail: z
    .union([z.literal(""), z.email("Enter a valid email address, or leave it blank.")])
    .optional(),
});
export type FeedbackInput = z.input<typeof feedbackInput>;

/** Works out what's being reported, so staff see a readable label. Only published things count. */
async function feedbackTarget(db: Database, d: z.output<typeof feedbackInput>) {
  if (d.targetType === "country") {
    if (!d.countryCode) return null;
    const [c] = await db.select().from(country).where(eq(country.code, d.countryCode));
    return c ? { targetId: null, countryCode: c.code, label: `${c.name} (country page)` } : null;
  }
  if (!d.targetId || !z.uuid().safeParse(d.targetId).success) return null;
  if (d.targetType === "emergency_number") {
    const [n] = await db
      .select({
        id: emergencyNumber.id,
        number: emergencyNumber.number,
        cc: emergencyNumber.countryCode,
        name: country.name,
      })
      .from(emergencyNumber)
      .innerJoin(country, eq(country.code, emergencyNumber.countryCode))
      .where(and(eq(emergencyNumber.id, d.targetId), published.number));
    return n ? { targetId: n.id, countryCode: n.cc, label: `${n.name} · ${n.number}` } : null;
  }
  if (d.targetType === "link") {
    const [l] = await db
      .select({
        id: helpLink.id,
        title: helpLink.title,
        cc: helpLink.countryCode,
        name: country.name,
      })
      .from(helpLink)
      .leftJoin(country, eq(country.code, helpLink.countryCode))
      .where(and(eq(helpLink.id, d.targetId), published.link));
    return l
      ? { targetId: l.id, countryCode: l.cc, label: `${l.name ?? "Worldwide"} · ${l.title}` }
      : null;
  }
  const [a] = await db
    .select({ id: helpArticle.id, title: helpArticle.title })
    .from(helpArticle)
    .where(and(eq(helpArticle.id, d.targetId), eq(helpArticle.status, "published")));
  return a ? { targetId: a.id, countryCode: null, label: `Article · ${a.title}` } : null;
}

export async function createHelpFeedback(
  db: Database,
  input: FeedbackInput,
  ctx: { reporterId?: string | null; reporterHash: string; now?: Date },
): Promise<ActionResult> {
  const now = ctx.now ?? new Date();
  const parsed = feedbackInput.safeParse(input);
  if (!parsed.success) return fieldFail(fieldErrorsOf(parsed.error));
  const d = parsed.data;

  const target = await feedbackTarget(db, d);
  if (!target) return fail("We couldn’t find that information. Please refresh the page.");

  return db.transaction(async (tx): Promise<ActionResult> => {
    // One at a time per visitor, so a double click can't file the same report twice.
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${ctx.reporterHash}))`);
    const [repeat] = await tx
      .select({ id: helpFeedback.id })
      .from(helpFeedback)
      .where(
        and(
          eq(helpFeedback.reporterHash, ctx.reporterHash),
          eq(helpFeedback.targetLabel, target.label),
          eq(helpFeedback.message, d.message),
          gte(helpFeedback.createdAt, new Date(now.getTime() - 60_000)),
        ),
      )
      .limit(1);
    if (repeat) return { ok: true };

    const [recent] = await tx
      .select({ n: count() })
      .from(helpFeedback)
      .where(
        and(
          eq(helpFeedback.reporterHash, ctx.reporterHash),
          gte(helpFeedback.createdAt, new Date(now.getTime() - DAY)),
        ),
      );
    if (recent.n >= MAX_FEEDBACK_PER_DAY) {
      return fail("You’ve sent a lot of reports today. Please try again tomorrow.");
    }

    await tx.insert(helpFeedback).values({
      targetType: d.targetType,
      targetId: target.targetId,
      countryCode: target.countryCode,
      targetLabel: target.label,
      message: d.message,
      reporterId: ctx.reporterId ?? null,
      reporterEmail: ctx.reporterId ? null : d.reporterEmail || null,
      reporterHash: ctx.reporterHash,
      createdAt: now,
    });
    return { ok: true };
  });
}

/* ------------------------------------------------------------------ */
/* Staff: overview                                                      */
/* ------------------------------------------------------------------ */

export type HelpEntryKind = "number" | "link" | "article";

export async function getHelpAdminData(
  db: Database,
  opts: { country?: string | null; now?: Date } = {},
) {
  const now = opts.now ?? new Date();
  const staleBefore = new Date(now.getTime() - REVIEW_INTERVAL_DAYS * DAY);
  const cc = opts.country && /^[A-Za-z]{2}$/.test(opts.country) ? opts.country.toUpperCase() : null;
  const worldwide = opts.country === "world";

  const needsReview = (table: typeof emergencyNumber | typeof helpLink | typeof helpArticle) =>
    or(
      eq(table.status, "draft"),
      isNull(table.lastReviewedAt),
      lt(table.lastReviewedAt, staleBefore),
    );

  const [numbers, links, articles, feedback, counts] = await Promise.all([
    db
      .select({
        id: emergencyNumber.id,
        countryCode: emergencyNumber.countryCode,
        countryName: country.name,
        number: emergencyNumber.number,
        services: emergencyNumber.services,
        label: emergencyNumber.label,
        notes: emergencyNumber.notes,
        sourceName: emergencyNumber.sourceName,
        sourceUrl: emergencyNumber.sourceUrl,
        status: emergencyNumber.status,
        lastReviewedAt: emergencyNumber.lastReviewedAt,
        reviewedBy: sql<
          string | null
        >`(select u.email from "user" u where u.id = "emergency_number"."reviewed_by_id")`,
        sortOrder: emergencyNumber.sortOrder,
      })
      .from(emergencyNumber)
      .innerJoin(country, eq(country.code, emergencyNumber.countryCode))
      .where(worldwide ? sql`false` : cc ? eq(emergencyNumber.countryCode, cc) : undefined)
      .orderBy(asc(country.name), asc(emergencyNumber.sortOrder), asc(emergencyNumber.createdAt)),
    db
      .select({
        id: helpLink.id,
        countryCode: helpLink.countryCode,
        countryName: country.name,
        category: helpLink.category,
        title: helpLink.title,
        url: helpLink.url,
        description: helpLink.description,
        status: helpLink.status,
        lastReviewedAt: helpLink.lastReviewedAt,
        reviewedBy: sql<
          string | null
        >`(select u.email from "user" u where u.id = "help_link"."reviewed_by_id")`,
        sortOrder: helpLink.sortOrder,
      })
      .from(helpLink)
      .leftJoin(country, eq(country.code, helpLink.countryCode))
      .where(
        worldwide ? isNull(helpLink.countryCode) : cc ? eq(helpLink.countryCode, cc) : undefined,
      )
      .orderBy(sql`${country.name} nulls first`, asc(helpLink.sortOrder), asc(helpLink.createdAt)),
    db
      .select({
        id: helpArticle.id,
        slug: helpArticle.slug,
        title: helpArticle.title,
        status: helpArticle.status,
        lastReviewedAt: helpArticle.lastReviewedAt,
        updatedAt: helpArticle.updatedAt,
        sortOrder: helpArticle.sortOrder,
      })
      .from(helpArticle)
      .orderBy(asc(helpArticle.sortOrder), asc(helpArticle.title)),
    db
      .select()
      .from(helpFeedback)
      .where(eq(helpFeedback.status, "open"))
      .orderBy(asc(helpFeedback.createdAt))
      .limit(100),
    Promise.all([
      db.select({ n: count() }).from(emergencyNumber).where(needsReview(emergencyNumber)),
      db.select({ n: count() }).from(helpLink).where(needsReview(helpLink)),
      db
        .select({ n: count() })
        .from(helpArticle)
        .where(or(isNull(helpArticle.lastReviewedAt), lt(helpArticle.lastReviewedAt, staleBefore))),
      db.select({ n: count() }).from(emergencyNumber).where(published.number),
    ]),
  ]);
  const [[numbersToReview], [linksToReview], [articlesToReview], [publishedNumbers]] = counts;
  return {
    numbers,
    links,
    articles,
    feedback,
    summary: {
      numbersToReview: numbersToReview.n,
      linksToReview: linksToReview.n,
      articlesToReview: articlesToReview.n,
      publishedNumbers: publishedNumbers.n,
      openFeedback: feedback.length,
    },
  };
}

/** For the admin overview: how much Travel Help needs attention. */
export async function getHelpAttention(db: Database, now = new Date()) {
  const staleBefore = new Date(now.getTime() - REVIEW_INTERVAL_DAYS * DAY);
  const [[n], [l], [f]] = await Promise.all([
    db
      .select({ n: count() })
      .from(emergencyNumber)
      .where(
        or(eq(emergencyNumber.status, "draft"), lt(emergencyNumber.lastReviewedAt, staleBefore)),
      ),
    db
      .select({ n: count() })
      .from(helpLink)
      .where(or(eq(helpLink.status, "draft"), lt(helpLink.lastReviewedAt, staleBefore))),
    db.select({ n: count() }).from(helpFeedback).where(eq(helpFeedback.status, "open")),
  ]);
  return { toReview: n.n + l.n, openFeedback: f.n };
}

export async function getArticleForStaff(db: Database, id: string) {
  if (!z.uuid().safeParse(id).success) return null;
  const [a] = await db
    .select({
      ...pickArticle(),
      reviewedBy: sql<
        string | null
      >`(select u.email from "user" u where u.id = "help_article"."reviewed_by_id")`,
    })
    .from(helpArticle)
    .where(eq(helpArticle.id, id));
  return a ?? null;
}

function pickArticle() {
  return {
    id: helpArticle.id,
    slug: helpArticle.slug,
    title: helpArticle.title,
    summary: helpArticle.summary,
    body: helpArticle.body,
    sortOrder: helpArticle.sortOrder,
    status: helpArticle.status,
    lastReviewedAt: helpArticle.lastReviewedAt,
    updatedAt: helpArticle.updatedAt,
  };
}

/* ------------------------------------------------------------------ */
/* Staff: editing                                                       */
/* ------------------------------------------------------------------ */

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max, `Keep it under ${max} characters.`)
    .optional()
    .transform((v) => v || null);

const sortOrder = z.coerce.number().int().min(0).max(999).default(0);

const numberInput = z.object({
  id: z.uuid().optional(),
  countryCode: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z]{2}$/, "Choose a country."),
  number: z
    .string()
    .trim()
    .superRefine((v, ctx) => {
      const err = validatePhoneNumber(v);
      if (err) ctx.addIssue({ code: "custom", message: err });
    })
    .transform(cleanPhoneNumber),
  services: z
    .array(z.enum(EMERGENCY_SERVICES))
    .min(1, "Choose at least one service.")
    .transform((s) => EMERGENCY_SERVICES.filter((x) => s.includes(x))),
  label: optionalText(120),
  notes: optionalText(400),
  sourceName: z.string().trim().min(3, "Name the official source.").max(160),
  sourceUrl: z
    .string()
    .trim()
    .superRefine((v, ctx) => {
      const err = validateHttpsUrl(v);
      if (err) ctx.addIssue({ code: "custom", message: err });
    }),
  sortOrder,
  checked: z.boolean(),
});
export type NumberInput = z.input<typeof numberInput>;

const linkInput = z.object({
  id: z.uuid().optional(),
  countryCode: z
    .string()
    .trim()
    .toUpperCase()
    .optional()
    .transform((v) => v || null)
    .refine((v) => v === null || /^[A-Z]{2}$/.test(v), "Choose a country."),
  category: z.enum(LINK_CATEGORIES, "Choose a category."),
  title: z.string().trim().min(3, "Give the link a title.").max(120),
  url: z
    .string()
    .trim()
    .superRefine((v, ctx) => {
      const err = validateHttpsUrl(v);
      if (err) ctx.addIssue({ code: "custom", message: err });
    }),
  description: optionalText(300),
  sortOrder,
  checked: z.boolean(),
});
export type LinkInput = z.input<typeof linkInput>;

const articleInput = z.object({
  id: z.uuid().optional(),
  slug: z
    .string()
    .trim()
    .superRefine((v, ctx) => {
      const err = validateSlug(v);
      if (err) ctx.addIssue({ code: "custom", message: err });
    }),
  title: z.string().trim().min(3, "Add a title.").max(100),
  summary: z.string().trim().min(10, "Add a one-line summary.").max(200),
  body: z.string().trim().min(40, "The article is too short.").max(20_000),
  sortOrder,
  checked: z.boolean(),
});
export type ArticleInput = z.input<typeof articleInput>;

/**
 * Publishing rule: an entry is public only if the person saving it ticked
 * "I've checked this against the official source today". Saving a published
 * entry without ticking it is refused, so a changed number can never stay
 * public with an old review date.
 */
function reviewState(
  checked: boolean,
  existing: { status: "draft" | "published" } | undefined,
  staff: Staff,
  now: Date,
): { ok: true; values: object } | { ok: false; fieldErrors: Record<string, string> } {
  if (checked) {
    return {
      ok: true,
      values: { status: "published", lastReviewedAt: now, reviewedById: staff.id },
    };
  }
  if (existing?.status === "published") {
    return {
      ok: false,
      fieldErrors: {
        checked:
          "This entry is public. Check it against the source to save changes, or unpublish it first.",
      },
    };
  }
  return { ok: true, values: { status: "draft" } };
}

async function assertCountry(db: Database, code: string | null) {
  if (!code) return true;
  const [c] = await db.select({ code: country.code }).from(country).where(eq(country.code, code));
  return Boolean(c);
}

export async function saveEmergencyNumber(
  db: Database,
  staff: Staff,
  input: NumberInput,
  now = new Date(),
): Promise<ActionResult<{ id: string; published: boolean }>> {
  const no = denied(staff);
  if (no) return no;
  const parsed = numberInput.safeParse(input);
  if (!parsed.success) return fieldFail(fieldErrorsOf(parsed.error));
  const { id, checked, ...d } = parsed.data;
  if (!(await assertCountry(db, d.countryCode)))
    return fieldFail({ countryCode: "Choose a country." });

  const [existing] = id
    ? await db.select().from(emergencyNumber).where(eq(emergencyNumber.id, id))
    : [];
  if (id && !existing) return fail("That number no longer exists.");
  const review = reviewState(checked, existing, staff, now);
  if (!review.ok) return fieldFail(review.fieldErrors);

  return db.transaction(async (tx) => {
    const values = { ...d, ...review.values, updatedAt: now };
    const [row] = existing
      ? await tx
          .update(emergencyNumber)
          .set(values)
          .where(eq(emergencyNumber.id, existing.id))
          .returning({ id: emergencyNumber.id, status: emergencyNumber.status })
      : await tx
          .insert(emergencyNumber)
          .values({ ...values, createdAt: now })
          .returning({ id: emergencyNumber.id, status: emergencyNumber.status });
    await audit(
      tx,
      staff,
      {
        action: existing ? "help.number.update" : "help.number.create",
        targetType: "emergency_number",
        targetId: row.id,
        details: {
          country: d.countryCode,
          number: d.number,
          services: d.services,
          source: d.sourceUrl,
          status: row.status,
          ...(existing && existing.number !== d.number ? { previousNumber: existing.number } : {}),
        },
      },
      now,
    );
    return { ok: true as const, data: { id: row.id, published: row.status === "published" } };
  });
}

export async function saveHelpLink(
  db: Database,
  staff: Staff,
  input: LinkInput,
  now = new Date(),
): Promise<ActionResult<{ id: string; published: boolean }>> {
  const no = denied(staff);
  if (no) return no;
  const parsed = linkInput.safeParse(input);
  if (!parsed.success) return fieldFail(fieldErrorsOf(parsed.error));
  const { id, checked, ...d } = parsed.data;
  if (!(await assertCountry(db, d.countryCode)))
    return fieldFail({ countryCode: "Choose a country." });

  const [existing] = id ? await db.select().from(helpLink).where(eq(helpLink.id, id)) : [];
  if (id && !existing) return fail("That link no longer exists.");
  const review = reviewState(checked, existing, staff, now);
  if (!review.ok) return fieldFail(review.fieldErrors);

  return db.transaction(async (tx) => {
    const values = { ...d, ...review.values, updatedAt: now };
    const [row] = existing
      ? await tx
          .update(helpLink)
          .set(values)
          .where(eq(helpLink.id, existing.id))
          .returning({ id: helpLink.id, status: helpLink.status })
      : await tx
          .insert(helpLink)
          .values({ ...values, createdAt: now })
          .returning({ id: helpLink.id, status: helpLink.status });
    await audit(
      tx,
      staff,
      {
        action: existing ? "help.link.update" : "help.link.create",
        targetType: "help_link",
        targetId: row.id,
        details: {
          country: d.countryCode ?? "worldwide",
          title: d.title,
          url: d.url,
          status: row.status,
        },
      },
      now,
    );
    return { ok: true as const, data: { id: row.id, published: row.status === "published" } };
  });
}

export async function saveHelpArticle(
  db: Database,
  staff: Staff,
  input: ArticleInput,
  now = new Date(),
): Promise<ActionResult<{ id: string; published: boolean }>> {
  const no = denied(staff);
  if (no) return no;
  const parsed = articleInput.safeParse(input);
  if (!parsed.success) return fieldFail(fieldErrorsOf(parsed.error));
  const { id, checked, ...d } = parsed.data;

  const [existing] = id ? await db.select().from(helpArticle).where(eq(helpArticle.id, id)) : [];
  if (id && !existing) return fail("That article no longer exists.");
  const [clash] = await db
    .select({ id: helpArticle.id })
    .from(helpArticle)
    .where(eq(helpArticle.slug, d.slug));
  if (clash && clash.id !== id)
    return fieldFail({ slug: "Another article already uses this address." });
  const review = reviewState(checked, existing, staff, now);
  if (!review.ok) return fieldFail(review.fieldErrors);

  return db.transaction(async (tx) => {
    const values = { ...d, ...review.values, updatedAt: now };
    const [row] = existing
      ? await tx
          .update(helpArticle)
          .set(values)
          .where(eq(helpArticle.id, existing.id))
          .returning({ id: helpArticle.id, status: helpArticle.status })
      : await tx
          .insert(helpArticle)
          .values({ ...values, createdAt: now })
          .returning({ id: helpArticle.id, status: helpArticle.status });
    await audit(
      tx,
      staff,
      {
        action: existing ? "help.article.update" : "help.article.create",
        targetType: "help_article",
        targetId: row.id,
        details: { slug: d.slug, title: d.title, status: row.status },
      },
      now,
    );
    return { ok: true as const, data: { id: row.id, published: row.status === "published" } };
  });
}

const TABLES = { number: emergencyNumber, link: helpLink, article: helpArticle } as const;
const TARGET_TYPES = {
  number: "emergency_number",
  link: "help_link",
  article: "help_article",
} as const;

async function entryLabel(
  db: Database | Parameters<Parameters<Database["transaction"]>[0]>[0],
  kind: HelpEntryKind,
  id: string,
) {
  if (kind === "number") {
    const [r] = await db
      .select({ a: emergencyNumber.countryCode, b: emergencyNumber.number })
      .from(emergencyNumber)
      .where(eq(emergencyNumber.id, id));
    return r ? `${r.a} ${r.b}` : null;
  }
  if (kind === "link") {
    const [r] = await db.select({ a: helpLink.title }).from(helpLink).where(eq(helpLink.id, id));
    return r?.a ?? null;
  }
  const [r] = await db
    .select({ a: helpArticle.title })
    .from(helpArticle)
    .where(eq(helpArticle.id, id));
  return r?.a ?? null;
}

/**
 * "Checked and still correct": records a fresh review (and publishes a draft).
 * The reviewer confirms they compared it with the source today.
 */
export async function confirmHelpEntry(
  db: Database,
  staff: Staff,
  kind: HelpEntryKind,
  id: string,
  now = new Date(),
): Promise<ActionResult> {
  const no = denied(staff);
  if (no) return no;
  if (!z.uuid().safeParse(id).success) return fail("That entry no longer exists.");
  const table = TABLES[kind];
  return db.transaction(async (tx) => {
    const [row] = await tx
      .update(table)
      .set({ status: "published", lastReviewedAt: now, reviewedById: staff.id, updatedAt: now })
      .where(eq(table.id, id))
      .returning({ id: table.id });
    if (!row) return fail("That entry no longer exists.");
    await audit(
      tx,
      staff,
      {
        action: `help.${kind}.review`,
        targetType: TARGET_TYPES[kind],
        targetId: id,
        details: { label: await entryLabel(tx, kind, id) },
      },
      now,
    );
    return { ok: true as const };
  });
}

const reasonText = z.string().trim().min(5, "Give a short reason (5+ characters).").max(500);

export async function unpublishHelpEntry(
  db: Database,
  staff: Staff,
  kind: HelpEntryKind,
  id: string,
  reason: string,
  now = new Date(),
): Promise<ActionResult> {
  const no = denied(staff);
  if (no) return no;
  const r = reasonText.safeParse(reason);
  if (!r.success) return fieldFail({ reason: r.error.issues[0].message });
  if (!z.uuid().safeParse(id).success) return fail("That entry no longer exists.");
  const table = TABLES[kind];
  return db.transaction(async (tx) => {
    const [row] = await tx
      .update(table)
      .set({ status: "draft", updatedAt: now })
      .where(and(eq(table.id, id), eq(table.status, "published")))
      .returning({ id: table.id });
    if (!row) return fail("It isn’t published.");
    await audit(
      tx,
      staff,
      {
        action: `help.${kind}.unpublish`,
        targetType: TARGET_TYPES[kind],
        targetId: id,
        reason: r.data,
        details: { label: await entryLabel(tx, kind, id) },
      },
      now,
    );
    return { ok: true as const };
  });
}

export async function deleteHelpEntry(
  db: Database,
  staff: Staff,
  kind: HelpEntryKind,
  id: string,
  reason: string,
  now = new Date(),
): Promise<ActionResult> {
  const no = denied(staff);
  if (no) return no;
  const r = reasonText.safeParse(reason);
  if (!r.success) return fieldFail({ reason: r.error.issues[0].message });
  if (!z.uuid().safeParse(id).success) return fail("That entry no longer exists.");
  const table = TABLES[kind];
  return db.transaction(async (tx) => {
    const label = await entryLabel(tx, kind, id);
    const [row] = await tx.delete(table).where(eq(table.id, id)).returning({ id: table.id });
    if (!row) return fail("That entry no longer exists.");
    await audit(
      tx,
      staff,
      {
        action: `help.${kind}.delete`,
        targetType: TARGET_TYPES[kind],
        targetId: id,
        reason: r.data,
        details: { label },
      },
      now,
    );
    return { ok: true as const };
  });
}

export async function resolveHelpFeedback(
  db: Database,
  staff: Staff,
  id: string,
  outcome: "actioned" | "dismissed",
  note: string,
  now = new Date(),
): Promise<ActionResult> {
  const no = denied(staff);
  if (no) return no;
  const n = z.string().trim().max(500).safeParse(note);
  if (!n.success) return fieldFail({ reason: "Keep it under 500 characters." });
  if (!z.uuid().safeParse(id).success) return fail("That report no longer exists.");
  return db.transaction(async (tx) => {
    const [row] = await tx
      .update(helpFeedback)
      .set({
        status: outcome,
        resolutionNote: n.data || null,
        resolvedById: staff.id,
        resolvedAt: now,
      })
      .where(and(eq(helpFeedback.id, id), eq(helpFeedback.status, "open")))
      .returning({ id: helpFeedback.id, label: helpFeedback.targetLabel });
    if (!row) return fail("Someone has already handled this report.");
    await audit(
      tx,
      staff,
      {
        action: `help.feedback.${outcome === "actioned" ? "action" : "dismiss"}`,
        targetType: "help_feedback",
        targetId: id,
        reason: n.data || null,
        details: { about: row.label },
      },
      now,
    );
    return { ok: true as const };
  });
}

/* ------------------------------------------------------------------ */
/* Seed                                                                 */
/* ------------------------------------------------------------------ */

const NUMBERS_KEY = "emergency_numbers_version";

/**
 * Publishes the emergency numbers in emergency-numbers.ts, once per list. Each
 * carries the day it was checked against its source. Staff always win: a number
 * they published, edited or unpublished is left exactly as it is, and because
 * the list is loaded once, one they delete stays deleted.
 */
export async function loadVerifiedNumbers(db: Database, now = new Date()) {
  return db.transaction(async (tx) => {
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${NUMBERS_KEY}))`);
    const [done] = await tx
      .select({ value: platformSetting.value })
      .from(platformSetting)
      .where(eq(platformSetting.key, NUMBERS_KEY));
    if (done?.value === VERIFIED_ON) return 0;
    const codes = new Set(
      (await tx.select({ code: country.code }).from(country)).map((c) => c.code),
    );
    if (codes.size === 0) return 0; // Nothing seeded yet: the seed calls this again.

    const key = (n: { countryCode: string; number: string }) =>
      `${n.countryCode}:${n.number.replace(/\D/g, "")}`;
    const existing = new Map(
      (await tx.select().from(emergencyNumber)).map((row) => [key(row), row]),
    );
    const order = new Map<string, number>();
    let published = 0;
    for (const n of VERIFIED_NUMBERS) {
      const sortOrder = order.get(n.countryCode) ?? 0;
      order.set(n.countryCode, sortOrder + 10);
      if (!codes.has(n.countryCode)) continue;
      const row = existing.get(key(n));
      // Anything a person has reviewed is theirs, published or not.
      if (row && (row.status === "published" || row.lastReviewedAt)) continue;
      const values = {
        ...n,
        label: n.label ?? null,
        notes: n.notes ?? null,
        sortOrder,
        status: "published" as const,
        lastReviewedAt: new Date(`${VERIFIED_ON}T00:00:00Z`),
        updatedAt: now,
      };
      if (row) await tx.update(emergencyNumber).set(values).where(eq(emergencyNumber.id, row.id));
      else await tx.insert(emergencyNumber).values(values);
      published++;
    }
    await tx
      .insert(platformSetting)
      .values({ key: NUMBERS_KEY, value: VERIFIED_ON, updatedAt: now })
      .onConflictDoUpdate({
        target: platformSetting.key,
        set: { value: VERIFIED_ON, updatedAt: now },
      });
    return published;
  });
}

/** Every country, A to Z, with its published emergency numbers (none = not verified yet). */
export async function listEmergencyDirectory(db: Database) {
  const [countries, numbers] = await Promise.all([
    listAllCountries(db),
    db
      .select({
        id: emergencyNumber.id,
        countryCode: emergencyNumber.countryCode,
        number: emergencyNumber.number,
        services: emergencyNumber.services,
        label: emergencyNumber.label,
        notes: emergencyNumber.notes,
        sourceName: emergencyNumber.sourceName,
        sourceUrl: emergencyNumber.sourceUrl,
        lastReviewedAt: emergencyNumber.lastReviewedAt,
      })
      .from(emergencyNumber)
      .where(published.number)
      .orderBy(asc(emergencyNumber.sortOrder), asc(emergencyNumber.createdAt)),
  ]);
  const byCountry = Map.groupBy(numbers, (n) => n.countryCode);
  return countries.map((c) => ({ ...c, numbers: byCountry.get(c.code) ?? [] }));
}

/**
 * Loads the starter content into empty tables (see starter-content.ts).
 * Links arrive as drafts; articles are published.
 * Countries missing from the database are skipped.
 */
export async function seedStarterHelpContent(db: Database) {
  const codes = new Set((await db.select({ code: country.code }).from(country)).map((c) => c.code));
  const added = { links: 0, articles: 0 };
  const [[l], [a]] = await Promise.all([
    db.select({ n: count() }).from(helpLink),
    db.select({ n: count() }).from(helpArticle),
  ]);
  if (l.n === 0) {
    const rows = STARTER_LINKS.filter((s) => !s.countryCode || codes.has(s.countryCode)).map(
      (s, i) => ({
        countryCode: s.countryCode,
        category: s.category,
        title: s.title,
        url: s.url,
        description: s.description ?? null,
        sortOrder: i,
      }),
    );
    if (rows.length) await db.insert(helpLink).values(rows);
    added.links = rows.length;
  }
  if (a.n === 0) {
    await db
      .insert(helpArticle)
      .values(
        STARTER_ARTICLES.map((s, i) => ({ ...s, sortOrder: i * 10, status: "published" as const })),
      );
    added.articles = STARTER_ARTICLES.length;
  }
  return added;
}

/** Article ids/slugs for the sitemap and static params. */
export async function listPublishedHelpPaths(db: Database) {
  const [articles, countries] = await Promise.all([
    db
      .select({ slug: helpArticle.slug, updatedAt: helpArticle.updatedAt })
      .from(helpArticle)
      .where(eq(helpArticle.status, "published")),
    listHelpCountries(db),
  ]);
  return { articles, countries };
}
