import { expect, test } from "./helpers";

test("a launch route has its own indexable page, even with no listings", async ({ page }) => {
  await page.goto("/routes/canada-to-pakistan");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Canada to Pakistan");
  await expect(page).toHaveTitle(/Canada to Pakistan/);
  expect(await page.locator('meta[name="robots"]').count()).toBe(0);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
    "href",
    /\/routes\/canada-to-pakistan$/,
  );

  // Breadcrumbs for people and for search engines.
  const crumbs = page.getByRole("navigation", { name: "Breadcrumb" });
  await expect(crumbs.getByRole("link", { name: "Routes" })).toHaveAttribute("href", "/routes");
  const ld = JSON.parse(
    (await page.locator('script[type="application/ld+json"]').textContent()) ?? "{}",
  );
  expect(ld["@type"]).toBe("BreadcrumbList");
  expect(ld.itemListElement).toHaveLength(3);

  // Ways in, and the official rules for the destination.
  await expect(page.getByRole("button", { name: /Email me when a listing matches/ })).toBeVisible();
  await expect(page.getByRole("link", { name: /Pakistan Customs/ })).toHaveAttribute(
    "href",
    "https://www.fbr.gov.pk/",
  );
  await expect(page.getByRole("link", { name: /Emergency numbers in Pakistan/ })).toHaveAttribute(
    "href",
    "/help/countries/pk",
  );
});

test("routes that don't exist are not found and kept out of search engines", async ({ page }) => {
  for (const path of ["/routes/canada-to-narnia", "/routes/pakistan-to-pakistan"]) {
    await page.goto(path);
    await expect(page.getByRole("heading", { level: 1 }), path).toHaveText(/can.t find that page/);
    await expect(
      page.locator('meta[name="robots"][content*="noindex"]').first(),
      path,
    ).toBeAttached();
  }
});

test("routes are linked from the homepage, the footer and the routes page", async ({
  page,
  request,
}) => {
  await page.goto("/");
  const popular = page.locator("section", { has: page.getByText("Popular routes") });
  await expect(popular.getByRole("link", { name: "Canada to Pakistan" })).toHaveAttribute(
    "href",
    "/routes/canada-to-pakistan",
  );
  await expect(
    page.getByRole("contentinfo").getByRole("link", { name: "Popular routes" }),
  ).toHaveAttribute("href", "/routes");

  await page.goto("/routes");
  for (const name of [
    "Canada to Pakistan",
    "United Kingdom to Pakistan",
    "United Arab Emirates to Pakistan",
  ]) {
    await expect(page.getByRole("link", { name })).toBeVisible();
  }

  const xml = await (await request.get("/sitemap.xml")).text();
  expect(xml).toContain("/routes/canada-to-pakistan</loc>");
  expect(xml).toContain("/routes</loc>");
});
