import { expect, signIn, test } from "./helpers";

// §17.17 Travel Help is public: no sign-in and no payment.
test("Travel Help is open to everyone without signing in", async ({ page }) => {
  const res = await page.goto("/help");
  expect(res?.status()).toBe(200);
  expect(page.url()).toMatch(/\/help$/);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(page.getByText(/sign in to|pay to/i)).toHaveCount(0);
});

test("Travel Help search finds topics and guides, and opens them", async ({ page }) => {
  await page.goto("/help");
  const search = page.getByRole("searchbox", { name: "What do you need help with?" });
  const results = page.getByRole("search").locator("xpath=..").getByRole("listitem");

  // A topic that sits inside a folded tip opens when chosen.
  await search.fill("esim");
  await results.filter({ hasText: "Stay connected" }).getByRole("link").click();
  await expect(page).toHaveURL(/#staying-connected$/);
  await expect(page.getByText(/compare a local SIM or eSIM/)).toBeInViewport();

  // Guides from the database are searched too; a small typo is fine.
  await search.fill("insurence");
  await results.filter({ hasText: "Travel insurance" }).getByRole("link").click();
  await page.waitForURL(/\/help\/travel-insurance$/);

  await page.goto("/help");
  await search.fill("zzzzz");
  await expect(page.getByText(/Nothing here matches/)).toBeVisible();
  await page.getByRole("button", { name: "Lost luggage" }).click();
  await expect(results.first()).toContainText(/bag/i);
  await page.getByRole("button", { name: "Clear search" }).click();
  await expect(page.getByRole("link", { name: "My bag is missing" })).toBeVisible();
});

test("the travel checklist remembers what was ticked", async ({ page }) => {
  await page.goto("/help");
  await page.getByText("Check in online and confirm the terminal").click();
  await expect(page.getByText("19 left to do")).toBeVisible();
  await page.reload();
  await expect(
    page.getByRole("checkbox", { name: "Check in online and confirm the terminal" }),
  ).toBeChecked();
  await page.getByRole("button", { name: "Start again" }).click();
  await expect(page.getByText("20 things to tick off")).toBeVisible();
});

test("every in-page link on Travel Help leads somewhere", async ({ page }) => {
  await page.goto("/help");
  const missing = await page.evaluate(() =>
    [...document.querySelectorAll<HTMLAnchorElement>('main a[href*="#"]')]
      .filter((a) => a.pathname === location.pathname)
      .map((a) => a.hash)
      .filter((hash) => !document.getElementById(hash.slice(1))),
  );
  expect(missing).toEqual([]);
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
