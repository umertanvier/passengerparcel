import {
  account,
  CRON_SECRET,
  expect,
  isoDaysAhead,
  latestEmail,
  publishListing,
  signIn,
  test,
} from "./helpers";

// §17.7 search by origin, destination and date. Seeded: London → Lagos on
// day +20 (10 kg, $15/kg) and day +30 (4 kg, $9/kg), Manchester → Accra.
test("search by origin, destination and date", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("combobox", { name: "From" }).fill("London");
  await page.getByRole("combobox", { name: "To" }).fill("Lagos");
  await page.getByRole("button", { name: "Search" }).click();
  await page.waitForURL(/\/explore\?/);
  await expect(
    page.getByRole("heading", { name: "2 listings from London to Lagos" }),
  ).toBeVisible();

  await page.goto(`/explore?from=London&to=Lagos&date=${isoDaysAhead(20)}`);
  await expect(page.getByRole("heading", { name: "1 listing from London to Lagos" })).toBeVisible();

  await page.goto("/explore?from=Manchester&to=Accra");
  await expect(
    page.getByRole("heading", { name: "1 listing from Manchester to Accra" }),
  ).toBeVisible();
});

// §17.8 filter and sort.
test("filter by space and price, and sort", async ({ page }) => {
  await page.goto("/explore?from=London&to=Lagos&minKg=5");
  await expect(page.getByRole("heading", { name: "1 listing from London to Lagos" })).toBeVisible();

  await page.goto("/explore?from=London&to=Lagos&currency=USD&maxPrice=10");
  await expect(page.getByRole("heading", { name: "1 listing from London to Lagos" })).toBeVisible();

  await page.goto("/explore?from=London&to=Lagos");
  await page.getByLabel("Sort by").selectOption("price_low");
  await page.waitForURL(/sort=price_low/);
  const prices = await page.locator("main article").allInnerTexts();
  expect(prices[0]).toContain("$9");
  await page.getByLabel("Sort by").selectOption("price_high");
  await page.waitForURL(/sort=price_high/);
  expect((await page.locator("main article").allInnerTexts())[0]).toContain("$15");

  await page.goto("/explore?from=Tokyo&to=Lima");
  await expect(page.getByRole("heading", { name: "No listings match this search" })).toBeVisible();
});

// §17.10 save a search and get an email for a matching new listing.
test("a saved search sends an email alert for a new matching listing", async ({
  page,
  context,
}) => {
  await signIn(page, "member");
  await page.goto("/explore?from=Glasgow&to=Kumasi");
  await page.getByRole("button", { name: /Email me when a listing matches|Save search/ }).click();
  await page.getByRole("button", { name: "Save search" }).click();
  await expect(page.getByText(/Saved\. We’ll email you/)).toBeVisible();

  await signIn(page, "publisher");
  await publishListing(page, {
    from: ["United Kingdom", "Glasgow"],
    to: ["Ghana", "Kumasi"],
    departure: isoDaysAhead(45),
    deadline: isoDaysAhead(43),
    kg: "6",
    price: "11",
    email: "pat.glasgow@example.test",
  });

  // The alerts job runs on a schedule (Vercel Cron); trigger it now.
  const unauthorised = await page.request.get("/api/cron/alerts");
  expect(unauthorised.status()).toBe(401);
  const run = await page.request.get("/api/cron/alerts", {
    headers: { authorization: `Bearer ${CRON_SECRET}` },
  });
  expect(run.ok()).toBeTruthy();

  const mail = await latestEmail(context, account("member").email, /new listing/i);
  expect(mail.text).toContain("Glasgow");
  expect(mail.links.some((l) => l.includes("/listings/"))).toBeTruthy();
  // Alert emails never include the traveller's contact details.
  expect(mail.text).not.toContain("pat.glasgow@example.test");
});

// §17.12 listings expire automatically (the expiry rules themselves are unit
// tested in tests/listings*.test.ts; this checks the scheduled job runs).
test("the expiry job is protected and runs", async ({ page }) => {
  expect((await page.request.get("/api/cron/expire")).status()).toBe(401);
  const res = await page.request.get("/api/cron/expire", {
    headers: { authorization: `Bearer ${CRON_SECRET}` },
  });
  expect(res.ok()).toBeTruthy();
  expect(await res.json()).toBeTruthy();
});
