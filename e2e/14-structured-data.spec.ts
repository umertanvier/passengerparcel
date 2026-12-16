import { expect, test } from "./helpers";

test("pages carry valid structured data", async ({ page }) => {
  await page.goto("/explore?from=London&to=Lagos");
  const listing = await page.locator('main a[href^="/listings/"]').first().getAttribute("href");
  for (const path of ["/", "/help/travel-insurance", "/help/countries/gb", listing!]) {
    await page.goto(path);
    const script = page.locator('script[type="application/ld+json"]');
    await expect(script.first(), path).toBeAttached();
    for (const block of await script.allTextContents())
      expect(JSON.parse(block)["@context"], path).toBe("https://schema.org");
  }
});
