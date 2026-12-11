import { expect, signIn, test } from "./helpers";

// §17.17 Travel Help is public: no sign-in and no payment.
test("Travel Help is open to everyone without signing in", async ({ page }) => {
  const res = await page.goto("/help");
  expect(res?.status()).toBe(200);
  expect(page.url()).toMatch(/\/help$/);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(page.getByText(/sign in to|pay to/i)).toHaveCount(0);
});

// §17.18 emergency numbers show their country, source and review date.
test("emergency numbers show the country, source and review date", async ({ page }) => {
  // Starter numbers are drafts until a reviewer checks and publishes them.
  await page.goto("/help/countries/gb");
  await expect(page.getByText(/haven’t reviewed emergency numbers/)).toBeVisible();

  await signIn(page, "admin");
  await page.goto("/admin/help#numbers");
  const entry = page
    .locator("#numbers li")
    .filter({ hasText: "United Kingdom" })
    .filter({ hasText: "999" })
    .first();
  await entry.getByRole("button", { name: "Check and publish" }).click();
  await entry.getByRole("checkbox", { name: /I’ve checked this/ }).check();
  await entry.getByRole("button", { name: "Publish" }).click();
  await expect(entry.getByRole("button", { name: "Still correct" })).toBeVisible();

  await page.request.post("/api/auth/sign-out", { headers: { origin: "http://localhost:3100" } });
  await page.goto("/help/countries/gb");
  await expect(page.getByText("999").first()).toBeVisible();
  await expect(page.getByText(/Applies in United Kingdom\. Source:/).first()).toBeVisible();
  await expect(page.getByText(/Last reviewed/).first()).toBeVisible();
});

// §17.22 legal pages and acknowledgements, without claiming immunity.
test("legal pages exist and don't claim immunity from liability", async ({ page }) => {
  for (const path of [
    "/legal/terms",
    "/legal/privacy",
    "/legal/prohibited-content",
    "/legal/cookies",
    "/safety",
  ]) {
    const res = await page.goto(path);
    expect(res?.status(), path).toBe(200);
    const text = (await page.locator("main").innerText()).toLowerCase();
    expect(text, path).not.toMatch(
      /immune|immunity|not liable for anything|no liability whatsoever/,
    );
  }
  await page.goto("/register");
  await expect(
    page.getByRole("checkbox", { name: /I agree to the Terms of Service/ }),
  ).toBeVisible();
});

// §17.20 no demo data shown as real: the E2E data is all clearly test data,
// and the demo seeding script refuses to run in production (unit tested).
test("no sample or placeholder content on public pages", async ({ page }) => {
  for (const path of ["/", "/explore", "/how-it-works", "/about", "/help"]) {
    await page.goto(path);
    const text = await page.locator("body").innerText();
    expect(text, path).not.toMatch(/lorem ipsum|John Doe|Jane Doe|\[demo\]|sample listing/i);
  }
});
