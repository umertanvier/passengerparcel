import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { createDb, type DbConnection } from "@/db/create-db";
import {
  auditLog,
  country,
  emergencyNumber,
  helpArticle,
  helpFeedback,
  helpLink,
  platformSetting,
  user,
} from "@/db/schema";
import {
  cleanPhoneNumber,
  describeServices,
  isStale,
  REVIEW_INTERVAL_DAYS,
  slugify,
  telHref,
  validateHttpsUrl,
  validatePhoneNumber,
  validateSlug,
} from "@/lib/help";
import { parseHelpMarkdown, parseInline, safeHref } from "@/lib/help-markdown";
import { buildSitemap } from "@/lib/sitemap";
import { hasPermission, isStaff } from "@/server/auth/permissions";
import {
  createHelpFeedback,
  deleteHelpEntry,
  getArticleForStaff,
  getCountryHelp,
  getHelpAdminData,
  getHelpAttention,
  getMainEmergencyNumber,
  getPublishedArticle,
  listPublishedArticles,
  listPublishedHelpPaths,
  MAX_FEEDBACK_PER_DAY,
  resolveHelpFeedback,
  saveEmergencyNumber,
  saveHelpArticle,
  saveHelpLink,
  listEmergencyDirectory,
  loadVerifiedNumbers,
  seedStarterHelpContent,
  unpublishHelpEntry,
} from "@/server/help/service";
import { VERIFIED_NUMBERS, VERIFIED_ON } from "@/server/help/emergency-numbers";
import { STARTER_ARTICLES } from "@/server/help/starter-content";
import type { Staff } from "@/server/moderation/service";

const DAY = 86_400_000;
const NOW = new Date("2027-01-10T09:00:00Z");

describe("help rules", () => {
  it("validates and cleans phone numbers", () => {
    expect(validatePhoneNumber("112")).toBeNull();
    expect(validatePhoneNumber("+44 20 7946 0000")).toBeNull();
    expect(validatePhoneNumber("1 800 463 4393")).toBeNull();
    expect(validatePhoneNumber("1")).toMatch(/2 to 15 digits/);
    expect(validatePhoneNumber("call 999")).toMatch(/digits only/);
    expect(validatePhoneNumber("99+9")).toMatch(/digits only/);
    expect(cleanPhoneNumber("  1 800   463 4393 ")).toBe("1 800 463 4393");
    expect(telHref("1 800 463 4393")).toBe("tel:18004634393");
    expect(telHref("+44 (20) 7946-0000")).toBe("tel:+442079460000");
  });

  it("accepts only https source links", () => {
    expect(validateHttpsUrl("https://www.gov.uk/foreign-travel-advice")).toBeNull();
    expect(validateHttpsUrl("http://example.com")).toMatch(/https/);
    expect(validateHttpsUrl("javascript:alert(1)")).toMatch(/https/);
    expect(validateHttpsUrl("gov.uk")).toMatch(/full link/);
    expect(validateHttpsUrl("https://localhost")).toMatch(/website/);
  });

  it("describes services in a fixed order", () => {
    expect(describeServices(["fire", "police", "ambulance"])).toBe("Police, ambulance and fire");
    expect(describeServices(["police"])).toBe("Police");
    expect(describeServices(["ambulance", "fire"])).toBe("Ambulance and fire");
  });

  it("flags entries not reviewed within the interval", () => {
    expect(isStale(null, NOW)).toBe(true);
    expect(isStale(new Date(NOW.getTime() - 10 * DAY), NOW)).toBe(false);
    expect(isStale(new Date(NOW.getTime() - (REVIEW_INTERVAL_DAYS + 1) * DAY), NOW)).toBe(true);
  });

  it("makes and checks article addresses", () => {
    expect(slugify("Lost & delayed baggage: what to do")).toBe(
      "lost-and-delayed-baggage-what-to-do",
    );
    expect(slugify("Café rules")).toBe("cafe-rules");
    expect(validateSlug("travel-safety")).toBeNull();
    expect(validateSlug("Travel Safety")).toMatch(/lowercase/);
    expect(validateSlug("countries")).toMatch(/reserved/);
  });
});

describe("help markdown", () => {
  it("parses headings, lists, callouts and paragraphs", () => {
    const blocks = parseHelpMarkdown(
      "## First steps\n- One\n- Two\n  continued\n\n1. Do this\n2. Then this\n\n> Important\n> note\n\nPlain text\nsame paragraph\n### Small",
    );
    expect(blocks.map((b) => b.type)).toEqual([
      "heading",
      "list",
      "list",
      "callout",
      "paragraph",
      "heading",
    ]);
    const bullets = blocks[1];
    expect(bullets.type === "list" && bullets.items.map((i) => i[0])).toEqual([
      { type: "text", text: "One" },
      { type: "text", text: "Two continued" },
    ]);
    expect(blocks[2].type === "list" && blocks[2].ordered).toBe(true);
    expect(blocks[3]).toEqual({
      type: "callout",
      content: [{ type: "text", text: "Important note" }],
    });
    expect(blocks[5]).toMatchObject({ type: "heading", level: 3 });
  });

  it("allows only safe links and never produces HTML", () => {
    expect(parseInline("Read **this** and [our guide](/help/x).")).toEqual([
      { type: "text", text: "Read " },
      { type: "strong", text: "this" },
      { type: "text", text: " and " },
      { type: "link", text: "our guide", href: "/help/x" },
      { type: "text", text: "." },
    ]);
    // Unsafe links stay as plain text.
    expect(parseInline("[x](javascript:alert(1))")).toEqual([
      { type: "text", text: "[x](javascript:alert(1))" },
    ]);
    expect(parseInline("[x](http://example.com)")[0].type).toBe("text");
    expect(parseInline("[x](//evil.example)")[0].type).toBe("text");
    expect(parseInline("<script>alert(1)</script>")).toEqual([
      { type: "text", text: "<script>alert(1)</script>" },
    ]);
    expect(safeHref("https://www.gov.uk/x")).toBe("https://www.gov.uk/x");
  });

  it("parses every starter article without losing text", () => {
    for (const a of STARTER_ARTICLES) {
      const blocks = parseHelpMarkdown(a.body);
      expect(blocks.length).toBeGreaterThan(1);
      const links = JSON.stringify(blocks).match(/"type":"link"/g) ?? [];
      const written = a.body.match(/\]\(/g) ?? [];
      expect(links.length, a.slug).toBe(written.length);
    }
  });
});

describe("permissions", () => {
  it("lets admins and content reviewers edit help, nobody else", () => {
    expect(hasPermission("admin", "help:edit")).toBe(true);
    expect(hasPermission("content_reviewer", "help:edit")).toBe(true);
    expect(hasPermission("moderator", "help:edit")).toBe(false);
    expect(hasPermission("user", "help:edit")).toBe(false);
    expect(hasPermission("content_reviewer", "listing:moderate")).toBe(false);
    expect(hasPermission("content_reviewer", "user:ban")).toBe(false);
    expect(isStaff("content_reviewer")).toBe(true);
  });
});

describe("starter content", () => {
  it("uses https official sources for every number", () => {
    for (const n of VERIFIED_NUMBERS) {
      expect(validateHttpsUrl(n.sourceUrl), n.number).toBeNull();
      expect(validatePhoneNumber(n.number), n.number).toBeNull();
      expect(n.services.length).toBeGreaterThan(0);
    }
  });
});

describe("travel help (database)", () => {
  let conn: DbConnection;
  const admin: Staff = { id: "admin", email: "admin@example.com", role: "admin" };
  const reviewer: Staff = { id: "rev", email: "rev@example.com", role: "content_reviewer" };
  const mod: Staff = { id: "mod", email: "mod@example.com", role: "moderator" };

  const numberInput = (o: Record<string, unknown> = {}) => ({
    countryCode: "NG",
    number: "112",
    services: ["police", "ambulance", "fire"] as ("police" | "ambulance" | "fire")[],
    sourceName: "FCDO travel advice",
    sourceUrl: "https://www.gov.uk/foreign-travel-advice/nigeria/getting-help",
    checked: true,
    ...o,
  });

  beforeAll(async () => {
    conn = createDb({ pgliteDataDir: "memory://" });
    await conn.migrate();
    await conn.db.insert(country).values([
      { code: "GB", name: "United Kingdom" },
      { code: "NG", name: "Nigeria" },
      { code: "FR", name: "France" },
      { code: "IS", name: "Iceland" },
    ]);
    for (const [id, role] of [
      ["admin", "admin"],
      ["rev", "content_reviewer"],
      ["mod", "moderator"],
      ["alice", "user"],
    ]) {
      await conn.db.insert(user).values({
        id,
        name: id,
        email: `${id}@example.com`,
        emailVerified: true,
        role,
      });
    }
  });

  afterAll(async () => {
    await conn.close();
  });

  beforeEach(async () => {
    await conn.db.delete(helpFeedback);
    await conn.db.delete(emergencyNumber);
    await conn.db.delete(helpLink);
    await conn.db.delete(helpArticle);
    await conn.db.delete(auditLog);
    await conn.db.delete(platformSetting);
  });

  it("seeds links as drafts and articles as published, once", async () => {
    const added = await seedStarterHelpContent(conn.db);
    expect(added.articles).toBe(STARTER_ARTICLES.length);
    expect(await conn.db.select().from(emergencyNumber)).toEqual([]);
    expect((await getCountryHelp(conn.db, "ng"))?.links).toEqual([]);
    expect((await listPublishedArticles(conn.db)).length).toBe(STARTER_ARTICLES.length);
    expect(await seedStarterHelpContent(conn.db)).toEqual({ links: 0, articles: 0 });
  });

  it("publishes the verified numbers once, with the day they were checked", async () => {
    const expected = VERIFIED_NUMBERS.filter((n) => ["GB", "NG", "FR"].includes(n.countryCode));
    expect(await loadVerifiedNumbers(conn.db, NOW)).toBe(expected.length);
    const fr = await getCountryHelp(conn.db, "FR");
    expect(fr?.numbers.map((n) => n.number)).toEqual(["112", "17", "15", "18", "114"]);
    expect(fr?.numbers[0].lastReviewedAt).toEqual(new Date(`${VERIFIED_ON}T00:00:00Z`));
    expect((await getMainEmergencyNumber(conn.db, "NG"))?.number).toBe("112");

    const directory = await listEmergencyDirectory(conn.db);
    const byCode = new Map(directory.map((c) => [c.code, c.numbers.length]));
    expect(byCode.get("FR")).toBe(5);
    expect(Math.min(...byCode.values())).toBe(0); // Unverified countries are listed, empty.

    // Loading again adds nothing, even after staff delete one.
    const reason = "No longer in use";
    const gone = fr!.numbers[4].id;
    expect((await deleteHelpEntry(conn.db, reviewer, "number", gone, reason)).ok).toBe(true);
    expect(await loadVerifiedNumbers(conn.db, NOW)).toBe(0);
    expect((await getCountryHelp(conn.db, "FR"))?.numbers).toHaveLength(4);
  });

  it("publishes untouched drafts but never overrides staff", async () => {
    const row = (o: object) => ({
      countryCode: "FR",
      number: "112",
      services: ["other" as const],
      sourceName: "Old source",
      sourceUrl: "https://example.org/",
      ...o,
    });
    await conn.db
      .insert(emergencyNumber)
      .values([
        row({}),
        row({ number: "15", lastReviewedAt: NOW }),
        row({ number: "17", status: "published", lastReviewedAt: NOW }),
      ]);
    await loadVerifiedNumbers(conn.db, NOW);
    const rows = await conn.db
      .select()
      .from(emergencyNumber)
      .where(eq(emergencyNumber.countryCode, "FR"));
    const get = (number: string) => rows.filter((r) => r.number === number);
    expect(get("112")).toMatchObject([
      { status: "published", services: ["police", "ambulance", "fire"] },
    ]);
    expect(get("15")).toMatchObject([{ status: "draft", sourceName: "Old source" }]);
    expect(get("17")).toMatchObject([{ status: "published", sourceName: "Old source" }]);
  });

  it("only staff with help:edit can change anything", async () => {
    const res = await saveEmergencyNumber(conn.db, mod, numberInput(), NOW);
    expect(res).toMatchObject({ ok: false, formError: expect.stringMatching(/permission/) });
    expect(await conn.db.select().from(emergencyNumber)).toEqual([]);
    const ok = await saveEmergencyNumber(conn.db, reviewer, numberInput(), NOW);
    expect(ok.ok).toBe(true);
  });

  it("validates numbers and their sources", async () => {
    const res = await saveEmergencyNumber(
      conn.db,
      admin,
      numberInput({
        number: "call us",
        services: [],
        sourceUrl: "http://x.com",
        countryCode: "ZZ",
      }),
      NOW,
    );
    expect(res.ok).toBe(false);
    if (res.ok) return;
    expect(Object.keys(res.fieldErrors ?? {}).sort()).toEqual(["number", "services", "sourceUrl"]);
    const unknown = await saveEmergencyNumber(
      conn.db,
      admin,
      numberInput({ countryCode: "ZZ" }),
      NOW,
    );
    expect(unknown).toMatchObject({ ok: false, fieldErrors: { countryCode: expect.any(String) } });
  });

  it("publishes only when checked, and never keeps a changed number public unchecked", async () => {
    const draft = await saveEmergencyNumber(conn.db, admin, numberInput({ checked: false }), NOW);
    if (!draft.ok) throw new Error(JSON.stringify(draft));
    expect(draft.data.published).toBe(false);
    expect((await getCountryHelp(conn.db, "NG"))?.numbers).toEqual([]);

    const later = new Date(NOW.getTime() + DAY);
    const pub = await saveEmergencyNumber(
      conn.db,
      admin,
      numberInput({ id: draft.data.id, checked: true }),
      later,
    );
    expect(pub).toMatchObject({ ok: true, data: { published: true } });

    // Editing a public number without re-checking is refused.
    const sneaky = await saveEmergencyNumber(
      conn.db,
      admin,
      numberInput({ id: draft.data.id, number: "199", checked: false }),
      later,
    );
    expect(sneaky).toMatchObject({ ok: false, fieldErrors: { checked: expect.any(String) } });
    const [row] = await conn.db.select().from(emergencyNumber);
    expect(row.number).toBe("112");
    expect(row.lastReviewedAt).toEqual(later);

    const actions = (await conn.db.select().from(auditLog)).map((a) => a.action);
    expect(actions).toEqual(["help.number.create", "help.number.update"]);
  });

  it("picks the main number for a destination", async () => {
    await saveEmergencyNumber(
      conn.db,
      admin,
      numberInput({ countryCode: "FR", number: "15", services: ["ambulance"] }),
      NOW,
    );
    await saveEmergencyNumber(
      conn.db,
      admin,
      numberInput({ countryCode: "FR", number: "114", services: ["other"] }),
      NOW,
    );
    await saveEmergencyNumber(
      conn.db,
      admin,
      numberInput({ countryCode: "FR", number: "112" }),
      NOW,
    );
    expect((await getMainEmergencyNumber(conn.db, "fr"))?.number).toBe("112");
    expect(await getMainEmergencyNumber(conn.db, "GB")).toBeNull();
  });

  it("unpublishes and deletes with a reason, and audits both", async () => {
    const res = await saveEmergencyNumber(conn.db, admin, numberInput(), NOW);
    if (!res.ok) throw new Error();
    const id = res.data.id;
    expect(await unpublishHelpEntry(conn.db, admin, "number", id, "no", NOW)).toMatchObject({
      ok: false,
      fieldErrors: { reason: expect.any(String) },
    });
    expect(
      await unpublishHelpEntry(conn.db, admin, "number", id, "Changed on the source", NOW),
    ).toEqual({ ok: true });
    expect((await getCountryHelp(conn.db, "NG"))?.numbers).toEqual([]);
    expect(
      await unpublishHelpEntry(conn.db, admin, "number", id, "Again please", NOW),
    ).toMatchObject({ ok: false });
    expect(await deleteHelpEntry(conn.db, admin, "number", id, "Duplicate entry", NOW)).toEqual({
      ok: true,
    });
    expect(await conn.db.select().from(emergencyNumber)).toEqual([]);
    const log = await conn.db.select().from(auditLog);
    expect(log.map((a) => a.action)).toEqual([
      "help.number.create",
      "help.number.unpublish",
      "help.number.delete",
    ]);
    expect(log[2].details).toEqual({ label: "NG 112" });
  });

  it("saves worldwide and country links", async () => {
    const world = await saveHelpLink(
      conn.db,
      admin,
      {
        countryCode: "",
        category: "embassy",
        title: "Find an embassy",
        url: "https://www.gov.uk/world/embassies",
        checked: true,
      },
      NOW,
    );
    expect(world.ok).toBe(true);
    const bad = await saveHelpLink(
      conn.db,
      admin,
      { countryCode: "NG", category: "nope" as never, title: "x", url: "ftp://x", checked: true },
      NOW,
    );
    expect(bad.ok).toBe(false);
    if (!bad.ok)
      expect(Object.keys(bad.fieldErrors ?? {}).sort()).toEqual(["category", "title", "url"]);
    await saveHelpLink(
      conn.db,
      admin,
      {
        countryCode: "NG",
        category: "travel_advice",
        title: "UK travel advice",
        url: "https://www.gov.uk/foreign-travel-advice/nigeria",
        checked: true,
      },
      NOW,
    );
    const ng = await getCountryHelp(conn.db, "NG");
    expect(ng?.links.map((l) => l.title)).toEqual(["UK travel advice"]);
    expect(ng?.worldwide.map((l) => l.title)).toEqual(["Find an embassy"]);
    expect((await getCountryHelp(conn.db, "GB"))?.worldwide).toHaveLength(1);
    expect(await getCountryHelp(conn.db, "ZZ")).toBeNull();
    expect(await getCountryHelp(conn.db, "<script>")).toBeNull();
  });

  it("edits articles, keeps addresses unique and hides drafts", async () => {
    const a = await saveHelpArticle(
      conn.db,
      admin,
      {
        slug: "packing-tips",
        title: "Packing tips",
        summary: "How to pack light and safely.",
        body: "## Pack light\n- Roll your clothes so they take less space.",
        checked: false,
      },
      NOW,
    );
    if (!a.ok) throw new Error(JSON.stringify(a));
    expect(await getPublishedArticle(conn.db, "packing-tips")).toBeNull();
    const clash = await saveHelpArticle(
      conn.db,
      admin,
      {
        slug: "packing-tips",
        title: "Other",
        summary: "Another summary here.",
        body: "Something long enough to be an article body.",
        checked: true,
      },
      NOW,
    );
    expect(clash).toMatchObject({ ok: false, fieldErrors: { slug: expect.any(String) } });
    await saveHelpArticle(
      conn.db,
      reviewer,
      {
        id: a.data.id,
        slug: "packing-tips",
        title: "Packing tips",
        summary: "How to pack light and safely.",
        body: "## Pack light\n- Roll your clothes so they take less space.",
        checked: true,
      },
      NOW,
    );
    expect((await getPublishedArticle(conn.db, "packing-tips"))?.title).toBe("Packing tips");
    expect((await getArticleForStaff(conn.db, a.data.id))?.reviewedBy).toBe("rev@example.com");
    expect(await getArticleForStaff(conn.db, "not-a-uuid")).toBeNull();

    const paths = await listPublishedHelpPaths(conn.db);
    const urls = buildSitemap("https://example.com", [], paths).map((e) => new URL(e.url).pathname);
    expect(urls).toContain("/help/packing-tips");
  });

  it("takes outdated-info reports, rate-limited, only about published things", async () => {
    const res = await saveEmergencyNumber(conn.db, admin, numberInput(), NOW);
    const draft = await saveEmergencyNumber(
      conn.db,
      admin,
      numberInput({ number: "199", checked: false }),
      NOW,
    );
    if (!res.ok || !draft.ok) throw new Error();
    const ctx = { reporterHash: "visitor-1", now: NOW };

    expect(
      await createHelpFeedback(
        conn.db,
        { targetType: "emergency_number", targetId: res.data.id, message: "short" },
        ctx,
      ),
    ).toMatchObject({ ok: false, fieldErrors: { message: expect.any(String) } });
    expect(
      await createHelpFeedback(
        conn.db,
        {
          targetType: "emergency_number",
          targetId: draft.data.id,
          message: "This number does not work any more.",
        },
        ctx,
      ),
    ).toMatchObject({ ok: false, formError: expect.any(String) });
    expect(
      await createHelpFeedback(
        conn.db,
        {
          targetType: "emergency_number",
          targetId: res.data.id,
          message: "This number does not work any more.",
          reporterEmail: "me@example.com",
        },
        ctx,
      ),
    ).toEqual({ ok: true });
    // Signed-in reporters' typed emails aren't stored (we already know who they are).
    await createHelpFeedback(
      conn.db,
      {
        targetType: "country",
        countryCode: "ng",
        message: "The page is missing the police number.",
        reporterEmail: "x@example.com",
      },
      { ...ctx, reporterId: "alice" },
    );
    const rows = await conn.db.select().from(helpFeedback).orderBy(helpFeedback.createdAt);
    expect(rows.map((r) => [r.targetLabel, r.reporterEmail])).toEqual([
      ["Nigeria · 112", "me@example.com"],
      ["Nigeria (country page)", null],
    ]);

    for (let i = 2; i < MAX_FEEDBACK_PER_DAY; i++) {
      await createHelpFeedback(
        conn.db,
        {
          targetType: "country",
          countryCode: "NG",
          message: `Report number ${i} about this page.`,
        },
        ctx,
      );
    }
    expect(
      await createHelpFeedback(
        conn.db,
        { targetType: "country", countryCode: "NG", message: "One more report about this page." },
        ctx,
      ),
    ).toMatchObject({ ok: false, formError: expect.stringMatching(/try again tomorrow/) });
    // A new day starts a new allowance.
    expect(
      await createHelpFeedback(
        conn.db,
        { targetType: "country", countryCode: "NG", message: "One more report about this page." },
        { ...ctx, now: new Date(NOW.getTime() + DAY + 1) },
      ),
    ).toEqual({ ok: true });

    const data = await getHelpAdminData(conn.db, { now: NOW });
    expect(data.summary.openFeedback).toBe(MAX_FEEDBACK_PER_DAY + 1);
    const first = data.feedback[0];
    expect(await resolveHelpFeedback(conn.db, mod, first.id, "actioned", "", NOW)).toMatchObject({
      ok: false,
    });
    expect(
      await resolveHelpFeedback(
        conn.db,
        reviewer,
        first.id,
        "actioned",
        "Updated from source",
        NOW,
      ),
    ).toEqual({ ok: true });
    expect(
      await resolveHelpFeedback(conn.db, reviewer, first.id, "dismissed", "", NOW),
    ).toMatchObject({
      ok: false,
      formError: expect.stringMatching(/already handled/),
    });
  });

  it("counts what needs review, including stale entries", async () => {
    await saveEmergencyNumber(conn.db, admin, numberInput({ checked: false }), NOW);
    const old = new Date(NOW.getTime() - (REVIEW_INTERVAL_DAYS + 5) * DAY);
    await saveEmergencyNumber(conn.db, admin, numberInput({ countryCode: "FR" }), old);
    await saveEmergencyNumber(
      conn.db,
      admin,
      numberInput({ countryCode: "GB", number: "999" }),
      NOW,
    );
    expect(await getHelpAttention(conn.db, NOW)).toEqual({ toReview: 2, openFeedback: 0 });
    const data = await getHelpAdminData(conn.db, { now: NOW });
    expect(data.summary).toMatchObject({ numbersToReview: 2, publishedNumbers: 2 });
    expect(data.numbers.map((n) => n.countryName)).toEqual(["France", "Nigeria", "United Kingdom"]);
    expect(data.numbers.find((n) => n.countryCode === "GB")?.reviewedBy).toBe("admin@example.com");
    const onlyGb = await getHelpAdminData(conn.db, { country: "gb", now: NOW });
    expect(onlyGb.numbers.map((n) => n.number)).toEqual(["999"]);
    const world = await getHelpAdminData(conn.db, { country: "world", now: NOW });
    expect(world.numbers).toEqual([]);
  });
});
