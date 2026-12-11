import { expect, signIn, test } from "./helpers";

// §17.19 mobile layouts work on common phone sizes. Runs in the "mobile"
// project (Pixel 7) and again at the narrowest common width (320 px).
const PAGES = [
  "/",
  "/explore",
  "/explore?from=London&to=Lagos",
  "/how-it-works",
  "/help",
  "/help/countries/gb",
  "/safety",
  "/legal/terms",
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
