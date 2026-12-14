import type { Page } from "@playwright/test";
import { expect, fillListingForm, isoDaysAhead, signIn, test } from "./helpers";
import { legalDoc, legalDocs } from "../src/content/legal";
import { VERIFIED_NUMBERS } from "../src/server/help/emergency-numbers";

const trip = {
  from: ["United Kingdom", "Leeds"] as [string, string],
  to: ["Nigeria", "Ibadan"] as [string, string],
  departure: isoDaysAhead(40),
  deadline: isoDaysAhead(38),
  kg: "5",
  price: "100",
  email: "pat.trips@example.test",
};

async function setTrial(page: Page, o: { enabled: boolean; start: string; end: string }) {
  await signIn(page, "admin");
  await page.goto("/admin/settings");
  await page.getByRole("button", { name: "Change trial" }).click();
  await page.getByRole("checkbox", { name: /Offer the free trial/ }).setChecked(o.enabled);
  await page.getByLabel("First free day").fill(o.start);
  await page.getByLabel("Expires at 00:00 on").fill(o.end);
  await page.locator("form", { hasText: "Offer the free" }).getByLabel(/Note/).fill("Browser test");
  await page
    .locator("form", { hasText: "Offer the free" })
    .getByRole("button", { name: /^(Save|Confirm|Change trial)/ })
    .click();
  await expect(page.getByText("Trial dates saved. They apply now.")).toBeVisible();
}

async function saveListing(page: Page, currency: "USD" | "CAD") {
  await page.goto("/dashboard/listings/new");
  await fillListingForm(page, { ...trip, currency });
  await page.getByRole("checkbox", { name: /I confirm this is my own trip/ }).check();
  await page.getByRole("button", { name: "Save listing" }).click();
  await page.waitForURL(/\/pay$/);
}

test("fees are charged in the listing's own currency, USD or CAD", async ({ page }) => {
  await signIn(page, "publisher");
  await saveListing(page, "CAD");
  await expect(page.getByText("CA$500.00").first()).toBeVisible();
  await page.getByRole("button", { name: /^Pay CA\$10\.00 and publish$/ }).click();
  await page.waitForURL(/\/dev\/checkout\//);
  await page.getByRole("button", { name: "Pay CA$10.00 (test)" }).click();
  await page.waitForURL(/\/dashboard\/payments\//);
  await expect(page.getByText("CA$10.00").first()).toBeVisible();

  await saveListing(page, "USD");
  await expect(page.getByRole("button", { name: /^Pay US\$10\.00 and publish$/ })).toBeVisible();

  // The live CAD listing keeps its own price, with US dollars only as a guide.
  await page.goto("/dashboard/listings");
  const live = page.locator("main li").filter({ hasText: "Leeds" }).filter({ hasText: "Live" });
  await live.getByRole("link", { name: "View" }).first().click();
  await page.waitForURL(/\/listings\//);
  await expect(page.getByText("CA$100.00").first()).toBeVisible();
  await expect(page.getByText(/About US\$[\d.]+ per kg/)).toBeVisible();
});

test("the trial is free while it runs, and the fee applies once it ends", async ({ page }) => {
  await setTrial(page, { enabled: true, start: isoDaysAhead(-1), end: isoDaysAhead(4) });
  await page.goto("/legal/fees#trial");
  await expect(page.getByText(/Publishing is free for 5 days/)).toBeVisible();
  await signIn(page, "publisher");
  await saveListing(page, "CAD");
  const payUrl = page.url();
  await expect(
    page.getByText("Publishing is free during our launch trial", { exact: true }),
  ).toBeVisible();
  await expect(page.getByRole("button", { name: /Publish free/ })).toBeVisible();

  // It ends while the page is still open: the old button can't publish for free.
  const other = await page.context().browser()!.newContext();
  const admin = await other.newPage();
  await setTrial(admin, { enabled: true, start: isoDaysAhead(-5), end: isoDaysAhead(0) });
  await other.close();
  await page.getByRole("button", { name: /Publish free/ }).click();
  await expect(page.getByText(/free trial has ended/).first()).toBeVisible();
  await page.goto(payUrl);
  await expect(page.getByRole("button", { name: /^Pay CA\$10\.00 and publish$/ })).toBeVisible();
  await page.goto("/legal/fees");
  await expect(
    page.getByText("The free trial has ended. The listing fee now applies."),
  ).toBeVisible();

  await setTrial(page, { enabled: false, start: "2026-12-13", end: "2026-12-18" });
});

test("every country in the emergency directory shows its verified numbers", async ({ page }) => {
  await page.goto("/help");
  const section = page.locator("#emergency-numbers");
  const picker = section.getByLabel("Which country are you in?");
  const codes = [...new Set(VERIFIED_NUMBERS.map((n) => n.countryCode))];
  expect(codes).toEqual(expect.arrayContaining(["PK", "IN", "CA", "US", "GB"]));
  for (const code of codes) {
    await picker.selectOption(code);
    const expected = VERIFIED_NUMBERS.filter((n) => n.countryCode === code);
    const rows = section.locator("[aria-live] li");
    await expect(rows, code).toHaveCount(expected.length);
    for (const [i, n] of expected.entries()) {
      await expect(rows.nth(i).getByRole("link").first(), code).toHaveText(n.number);
      await expect(rows.nth(i).getByRole("link", { name: n.sourceName })).toHaveAttribute(
        "href",
        n.sourceUrl,
      );
      await expect(rows.nth(i)).toContainText(/Last verified \d+ \w+ \d{4}/);
    }
  }
  await picker.selectOption("IS");
  await expect(section.getByText("We haven’t verified numbers for Iceland")).toBeVisible();
  await expect(section.getByText(/can’t send help/)).toBeVisible();
});

test("an admin can add, edit, publish and unpublish an emergency number", async ({ page }) => {
  const onPage = async (text: string | RegExp, shown: boolean) => {
    await page.goto("/help/countries/fj");
    await expect(page.getByText(text).first()).toBeVisible({ visible: shown });
  };
  await signIn(page, "admin");
  await page.goto("/admin/help?country=FJ");
  await page.getByRole("button", { name: "Add a number" }).click();
  const form = page.locator("form", { hasText: "Number, as dialled locally" });
  await form.getByLabel("Number, as dialled locally").fill("9990001");
  await form.getByRole("checkbox", { name: "Police" }).check();
  await form.getByLabel("Official source name").fill("Browser test source");
  await form.getByLabel("Source link (https)").fill("https://example.org/test");
  await form.getByRole("button", { name: "Save" }).click();
  const row = page.locator("#numbers li").filter({ hasText: /99900/ });
  await expect(row.getByText("Draft: not public")).toBeVisible();
  await onPage("9990001", false);
  await onPage(/haven’t verified emergency numbers for Fiji/, true);

  await page.goto("/admin/help?country=FJ");
  await row.getByRole("button", { name: "Edit" }).click();
  await row.getByLabel("Number, as dialled locally").fill("9990002");
  await row.getByRole("checkbox", { name: /I’ve checked this/ }).check();
  await row.getByRole("button", { name: "Save" }).click();
  await expect(row.getByText("Published", { exact: true })).toBeVisible();
  await onPage("9990002", true);

  await page.goto("/admin/help?country=FJ");
  await row.getByRole("button", { name: "Unpublish" }).click();
  await row.locator("textarea").fill("Browser test only");
  await row
    .getByRole("button", { name: /Unpublish|Confirm/ })
    .last()
    .click();
  await expect(row.getByText("Draft: not public")).toBeVisible();
  await onPage("9990002", false);
  await page.goto("/admin/help?country=FJ");
  await row.getByRole("button", { name: "Delete" }).click();
  await row.locator("textarea").fill("Browser test only");
  await row
    .getByRole("button", { name: /Delete|Confirm/ })
    .last()
    .click();
  await expect(row).toHaveCount(0);
});

test("every legal document opens from the Legal Centre, and its contents work", async ({
  page,
}) => {
  for (const doc of legalDocs) {
    await page.goto("/legal");
    await page
      .locator("main")
      .getByRole("link", { name: new RegExp(`^${doc.title}`) })
      .click();
    await page.waitForURL(`**/legal/${doc.slug}`);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(doc.title);
    const text = await page.locator("main").innerText();
    expect(text, doc.slug).toMatch(
      new RegExp(`Last updated\\s+${legalDoc(doc.slug).updated.label}`),
    );
    expect(text, doc.slug).not.toMatch(/draft|pending legal|lawyer|lorem|TODO|support@/i);

    // Every contents entry and every internal link leads somewhere.
    const problems = await page.evaluate(async () => {
      const bad: string[] = [];
      const seen = new Set<string>();
      for (const a of document.querySelectorAll<HTMLAnchorElement>("main a[href]")) {
        if (a.origin !== location.origin) continue;
        if (a.pathname === location.pathname && a.hash) {
          if (a.hash !== "#top" && !document.getElementById(a.hash.slice(1))) bad.push(a.hash);
        } else if (!seen.has(a.pathname)) {
          seen.add(a.pathname);
          const res = await fetch(a.pathname + a.search);
          if (!res.ok) bad.push(`${a.pathname} ${res.status}`);
        }
      }
      return bad;
    });
    expect(problems, doc.slug).toEqual([]);
  }
  await page.goto("/legal/prohibited-content");
  await expect(page).toHaveURL(/\/legal\/prohibited-items$/);
});

test("/faq leads to the questions on How It Works", async ({ page, request }) => {
  const res = await request.get("/faq", { maxRedirects: 0 });
  expect(res.status()).toBe(301);
  await page.goto("/faq");
  await expect(page).toHaveURL(/\/how-it-works$/);
  await expect(page.getByRole("heading", { name: "Frequently asked questions" })).toBeVisible();
});
