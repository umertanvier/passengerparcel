import { expect, isoDaysAhead, publishListing, signIn, test } from "./helpers";

test("a new listing shows on its route page, which also leads to an alert", async ({ page }) => {
  await signIn(page, "publisher");
  const href = await publishListing(page, {
    from: ["Canada", "Toronto"],
    to: ["Pakistan", "Karachi"],
    departure: isoDaysAhead(12),
    deadline: isoDaysAhead(10),
    kg: "6",
    price: "18",
    currency: "CAD",
    email: "pat.karachi@example.test",
  });
  await page.goto("/routes/canada-to-pakistan");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Canada to Pakistan");
  await expect(page.locator(`main a[href^="${href}"]`).first()).toBeVisible();
  await expect(page.getByRole("table")).toContainText("Canada Post");
  await page.getByRole("link", { name: "Email me about new trips" }).click();
  await page.waitForURL(/\/explore\?from=Canada&to=Pakistan/);
});

test("guides carry valid structured data", async ({ page }) => {
  for (const path of ["/", "/guides", "/guides/pakistan-customs-baggage-rules"]) {
    await page.goto(path);
    const blocks = await page.locator('script[type="application/ld+json"]').allTextContents();
    expect(blocks.length, path).toBeGreaterThan(0);
    for (const b of blocks) expect(JSON.parse(b)["@context"]).toBe("https://schema.org");
  }
});
