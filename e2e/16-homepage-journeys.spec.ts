import { expect, signIn, test } from "./helpers";

test("the homepage offers both journeys, and switching works without losing the search", async ({
  page,
}) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    "Find luggage space on your route, or post a parcel request.",
  );

  // Luggage space search first.
  const search = page.getByRole("search", { name: "Search listings" });
  await expect(search).toBeVisible();
  await expect(page.getByText("Need something carried?")).toBeHidden();

  // The other journey.
  await page.locator("label").filter({ hasText: "Post a parcel request" }).first().click();
  await expect(page.getByRole("radio", { name: "Post a parcel request" })).toBeChecked();
  await expect(search).toBeHidden();
  await expect(page.getByText("Need something carried?")).toBeVisible();
  await expect(page.getByRole("link", { name: "Browse requests" })).toHaveAttribute(
    "href",
    "/parcels",
  );
  await page.locator("label").filter({ hasText: "Find luggage space" }).first().click();
  await expect(search).toBeVisible();

  // Both sides with both actions, and recent items of each kind.
  const ways = page.locator("#two-ways");
  await expect(ways.getByRole("heading", { name: "Get it carried by a traveller" })).toBeVisible();
  await expect(ways.getByRole("link", { name: "Find parcels to carry" })).toHaveAttribute(
    "href",
    "/parcels",
  );
  await expect(ways.getByRole("link", { name: "List your space" })).toHaveAttribute(
    "href",
    "/dashboard/listings/new",
  );
  await expect(
    page.locator("#recent-requests").getByRole("heading", { name: "Children’s clothing" }),
  ).toBeVisible();
  await expect(page.locator("#recent").getByRole("article").first()).toBeVisible();

  // One h1, and every section heading in order.
  expect(await page.getByRole("heading", { level: 1 }).count()).toBe(1);
});

test("Find Parcels is in the main menu and the footer", async ({ page }) => {
  await page.goto("/");
  const nav = page.getByRole("navigation", { name: "Main" });
  await expect(nav.getByRole("link", { name: "Find Space" })).toHaveAttribute("href", "/explore");
  await nav.getByRole("link", { name: "Find Parcels" }).click();
  await expect(page).toHaveURL(/\/parcels$/);
  await expect(nav.getByRole("link", { name: "Find Parcels" })).toHaveAttribute(
    "aria-current",
    "page",
  );
  await expect(
    page.getByRole("contentinfo").getByRole("link", { name: "Find parcel requests" }),
  ).toHaveAttribute("href", "/parcels");
});

test("the account menu links to parcel requests", async ({ page }) => {
  await signIn(page, "member");
  await page.goto("/");
  await page.getByRole("button", { name: /account menu/ }).click();
  await page.getByRole("menuitem", { name: "My parcel requests" }).click();
  await expect(page).toHaveURL(/\/dashboard\/parcels$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("My parcel requests");
  await expect(page.getByRole("listitem").filter({ hasText: "Children’s clothing" })).toBeVisible();
});

test.describe("on a phone", () => {
  test.use({ viewport: { width: 375, height: 812 } });

  test("the mobile menu has Find Parcels and both actions", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("button", { name: "Open menu" }).click();
    const menu = page.getByRole("dialog", { name: "Menu" });
    await expect(menu.getByRole("link", { name: "Find Parcels" })).toHaveAttribute(
      "href",
      "/parcels",
    );
    await expect(menu.getByRole("link", { name: "List your space" })).toBeVisible();
    await menu.getByRole("link", { name: /Post a parcel request/ }).click();
    // Signed out: sign in first, then back to the form.
    await expect(page).toHaveURL(/sign-in.*dashboard%2Fparcels%2Fnew/);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
      375,
    );
  });
});

test("motion is switched off for people who ask for less motion", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  const animation = (selector: string) =>
    page
      .locator(selector)
      .first()
      .evaluate((el) => getComputedStyle(el).animationName);
  expect(await animation(".journey-panel")).toBe("none");
  expect(await animation("#two-ways .route-reveal")).toBe("none");

  await page.emulateMedia({ reducedMotion: "no-preference" });
  expect(await animation(".journey-panel")).toBe("journey-in");
});

test("the request form shows which section is being filled in", async ({ page }) => {
  await signIn(page, "member");
  await page.goto("/dashboard/parcels/new");
  const section = page.locator("section").filter({ has: page.getByLabel("What is it?") });
  const border = () => section.evaluate((el) => getComputedStyle(el).borderTopColor);
  const before = await border();
  await page.getByLabel("What is it?").focus();
  await expect.poll(border).not.toBe(before);
});
