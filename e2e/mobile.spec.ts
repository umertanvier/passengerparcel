import { legalDocs } from "../src/content/legal";
import { expect, runId, signIn, test } from "./helpers";

// §17.19 mobile layouts work on common phone sizes. Runs in the "mobile"
// project (Pixel 7) and again at the narrowest common width (320 px).
const PAGES = [
  "/",
  "/explore",
  "/explore?from=London&to=Lagos",
  "/how-it-works",
  "/help",
  "/help/countries/gb",
  "/guides",
  "/guides/carrying-items-for-others-airline-rules",
  "/guides/pakistan-customs-baggage-rules",
  "/routes/canada-to-pakistan",
  "/safety",
  "/contact",
  "/legal",
  ...legalDocs.map((d) => `/legal/${d.slug}`),
  "/sign-in",
  "/register",
];

async function expectNoSidewaysScroll(page: import("@playwright/test").Page, path: string) {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow, `${path} scrolls sideways by ${overflow}px`).toBeLessThanOrEqual(1);
}

for (const width of [412, 320]) {
  test(`public pages fit a ${width}px-wide phone`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    for (const path of PAGES) {
      await page.goto(path);
      await expectNoSidewaysScroll(page, path);
    }
  });
}

test("signed-in pages fit a phone", async ({ page }) => {
  await signIn(page, "publisher");
  for (const path of [
    "/dashboard",
    "/dashboard/listings",
    "/dashboard/listings/new",
    "/dashboard/alerts",
    "/dashboard/messages",
    "/dashboard/support",
    "/dashboard/profile",
  ]) {
    await page.goto(path);
    await expectNoSidewaysScroll(page, path);
  }
  // A listing page, with its contact box.
  await page.goto("/explore?from=London&to=Lagos");
  await page.locator("main article").first().getByRole("link").first().click();
  await page.waitForURL(/\/listings\//);
  await expectNoSidewaysScroll(page, page.url());
});

test("admin support fits a phone, with a ticket waiting", async ({ page }) => {
  const subject = `Phone ticket ${runId()}`;
  await page.goto("/contact?topic=question");
  await page.getByLabel("Your name").fill("Gale Guest");
  await page.getByLabel("Your email").fill("gale@example.test");
  await page.getByLabel("Subject").fill(subject);
  await page.locator("#support-message").fill("Does this page fit on a phone?");
  await page.getByRole("button", { name: "Send request" }).click();
  await page.waitForURL(/\/contact\/ticket\//);
  await expectNoSidewaysScroll(page, "guest ticket");

  await signIn(page, "admin");
  for (const path of ["/admin/support", "/admin/settings", "/admin/help"]) {
    await page.goto(path);
    await expect(page.getByRole("navigation", { name: "Admin" })).toContainText(/\d+ open/);
    await expectNoSidewaysScroll(page, path);
  }
  await page.goto("/admin/support");
  await page.getByRole("link", { name: subject }).click();
  await page.waitForURL(/\/admin\/support\/.+/);
  await expect(page.getByRole("heading", { level: 1, name: subject })).toBeVisible();
  await expectNoSidewaysScroll(page, "admin ticket");
});

test("the menu works on a phone", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Open menu" }).click();
  const menu = page.getByRole("dialog", { name: "Menu" });
  await expect(menu).toBeVisible();
  await menu
    .getByRole("link", { name: /Travel Help/ })
    .first()
    .click();
  await page.waitForURL(/\/help/);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
});

test("tap targets in the search form are large enough", async ({ page }) => {
  await page.goto("/");
  const button = await page.getByRole("button", { name: "Search" }).boundingBox();
  expect(button!.height).toBeGreaterThanOrEqual(44);
});
