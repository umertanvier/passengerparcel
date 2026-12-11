import { account, expect, ORIGIN, runId, signIn, test } from "./helpers";

// §17.13 report a listing; §17.14 admins review reports and moderate.
test("a visitor reports a listing and an admin resolves the report", async ({ page }) => {
  const details = `Asked me to pay by gift card ${runId()}`;
  await page.goto("/explore?from=Manchester&to=Accra");
  await page.locator("main article").first().getByRole("link").first().click();
  await page.waitForURL(/\/listings\//);
  await page.getByRole("button", { name: "Report this listing" }).click();
  await page.getByLabel("Reason").selectOption({ index: 1 });
  await page.getByLabel(/^Details/).fill(details);
  await page.getByRole("button", { name: "Send report" }).click();
  await expect(page.getByText("Thanks for telling us. Our team will review it.")).toBeVisible();

  await signIn(page, "admin");
  await page.goto("/admin/moderation#reports");
  const report = page.locator("main li").filter({ hasText: details });
  await expect(report).toBeVisible();
  await report.getByRole("button", { name: "Mark actioned" }).click();
  await report.getByRole("textbox").fill("Warned the publisher");
  await report.getByRole("button", { name: "Mark actioned" }).click();
  await expect(page.locator("main li").filter({ hasText: details })).toHaveCount(0);

  // Every staff action is in the audit log.
  await page.goto("/admin/audit");
  await expect(page.getByText(/report/i).first()).toBeVisible();
});

test("an admin can suspend an account, which blocks sign-in, and lift it", async ({ page }) => {
  const suspect = account("suspect");
  await signIn(page, "admin");
  await page.goto(`/admin/users?q=${encodeURIComponent(suspect.email)}`);
  await page.getByRole("link", { name: suspect.name }).first().click();
  await page.getByRole("button", { name: "Suspend" }).click();
  await page.getByRole("textbox", { name: /Reason/ }).fill("End-to-end test suspension");
  await page.getByRole("button", { name: "Suspend" }).last().click();
  await expect(page.getByRole("button", { name: "Lift suspension" })).toBeVisible();

  const blocked = await page.request.post("/api/auth/sign-in/email", {
    data: { email: suspect.email, password: suspect.password },
    headers: { origin: ORIGIN },
  });
  expect(blocked.ok()).toBeFalsy();

  await signIn(page, "admin");
  await page.goto(page.url());
  await page.getByRole("button", { name: "Lift suspension" }).click();
  await page.getByRole("textbox", { name: /Reason/ }).fill("End-to-end test: lifting");
  await page.getByRole("button", { name: "Lift suspension" }).last().click();
  await expect(page.getByRole("button", { name: "Suspend" })).toBeVisible();
  const again = await page.request.post("/api/auth/sign-in/email", {
    data: { email: suspect.email, password: suspect.password },
    headers: { origin: ORIGIN },
  });
  expect(again.ok()).toBeTruthy();
});

test("members can't open the admin area", async ({ page }) => {
  await signIn(page, "member");
  await page.goto("/admin");
  await expect(page.getByRole("link", { name: "Review & reports" })).toHaveCount(0);
  const res = await page.request.get("/admin/revenue");
  expect(await res.text()).not.toContain("Listing fees");
});

// §17.15 aggregate demand and zero-result searches.
test("admins see route demand and searches with no results", async ({ page, browser }) => {
  // Typed place names only show once at least two different visitors searched
  // them (privacy threshold), so search as two visitors.
  const town = `Nowhere${runId()}`;
  for (const ip of ["198.51.100.7", "198.51.100.8"]) {
    const visitor = await browser.newContext({ extraHTTPHeaders: { "x-forwarded-for": ip } });
    const p = await visitor.newPage();
    await p.goto(`/explore?from=${town}&to=Lagos`);
    await expect(p.getByRole("heading", { name: "No listings match this search" })).toBeVisible();
    await visitor.close();
  }

  await signIn(page, "admin");
  await page.goto("/admin/demand");
  await expect(page.getByRole("heading", { name: "Most searched routes" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Searches with no results" })).toBeVisible();
  // Search logging happens just after the response; allow a moment.
  await expect(async () => {
    await page.reload();
    await expect(page.getByText(new RegExp(town, "i")).first()).toBeVisible({ timeout: 1000 });
  }).toPass({ timeout: 15_000 });
});

// §17.16 listing-fee revenue.
test("admins see listing-fee revenue", async ({ page }) => {
  await signIn(page, "admin");
  await page.goto("/admin/revenue");
  await expect(page.getByRole("heading", { name: "Revenue", level: 1 })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Listing fees" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Recent payments" })).toBeVisible();
  // Earlier tests paid test fees, so there's at least one payment.
  await expect(page.getByText(/\$\d+\.\d\d/).first()).toBeVisible();
});

// §17.21 admins control which countries are open for listings.
test("admins open and close countries for listings", async ({ page }) => {
  await signIn(page, "admin");
  await page.goto("/admin/settings");
  await page.getByRole("button", { name: "Open a country" }).click();
  await page.getByLabel("Country", { exact: true }).selectOption({ label: "Japan (JP)" });
  await page.getByRole("textbox", { name: /Review note/ }).fill("E2E test: reviewed");
  await page.getByRole("button", { name: "Open a country" }).last().click();
  const japan = page.locator("main li").filter({ hasText: "Japan (JP)" });
  await expect(japan).toBeVisible();

  await page.goto("/dashboard/listings/new");
  await expect(
    page.getByLabel("Departure country").locator("option", { hasText: "Japan" }),
  ).toHaveCount(1);

  await page.goto("/admin/settings");
  await japan.getByRole("button", { name: "Close" }).click();
  await japan.getByRole("textbox").fill("E2E test: closing again");
  await japan.getByRole("button", { name: "Close" }).last().click();
  await expect(japan).toHaveCount(0);
  await page.goto("/dashboard/listings/new");
  await expect(
    page.getByLabel("Departure country").locator("option", { hasText: "Japan" }),
  ).toHaveCount(0);
});
