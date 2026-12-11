import {
  expect,
  fillListingForm,
  isoDaysAhead,
  publishListing,
  runId,
  signIn,
  test,
} from "./helpers";

const trip = {
  from: ["United Kingdom", "Birmingham"] as [string, string],
  to: ["Nigeria", "Abuja"] as [string, string],
  departure: isoDaysAhead(40),
  deadline: isoDaysAhead(37),
  kg: "20",
  price: "40",
};

// §17.2 valid route/date/capacity/price, §17.3 contact methods with consent.
test("the listing form validates route, dates, capacity, price and contact consent", async ({
  page,
}) => {
  await signIn(page, "publisher");
  await page.goto("/dashboard/listings/new");
  await page.getByRole("checkbox", { name: /I confirm this is my own trip/ }).check();
  await page.getByRole("button", { name: "Save listing" }).click();
  await expect(page.getByText("Please fix the highlighted fields.")).toBeVisible();
  await expect(page.getByText("Choose at least one way for people to contact you")).toBeVisible();

  await fillListingForm(page, {
    ...trip,
    departure: isoDaysAhead(-3),
    deadline: isoDaysAhead(-5),
    kg: "0",
    price: "abc",
  });
  // A contact method without its consent box isn't accepted.
  await page.getByRole("checkbox", { name: "Email", exact: true }).check();
  await page.getByRole("textbox", { name: "Email address" }).fill("pat@example.test");
  await page.getByRole("button", { name: "Save listing" }).click();
  await expect(page.getByText("Departure date can’t be in the past")).toBeVisible();
  await expect(page.getByText(/Capacity must be at least/)).toBeVisible();
  await expect(page.getByText(/Enter a price like/)).toBeVisible();
  await expect(page.getByText("Confirm you agree to show this contact method")).toBeVisible();
  await expect(page).toHaveURL(/\/new$/);
});

// §17.4 fee shown before paying, §17.6 a failed payment doesn't publish,
// §17.5 a successful payment publishes, §17.9 only chosen contact methods show.
test("fee is shown before paying; a declined payment doesn't publish; a paid one does", async ({
  page,
}) => {
  const tag = `Trip ${runId()}`;
  await signIn(page, "publisher");
  await page.goto("/dashboard/listings/new");
  await fillListingForm(page, { ...trip, email: "pat.trips@example.test", description: tag });
  // Live fee preview in the form: 2% of 20 kg × $40 = $16.
  await expect(page.getByText("$16.00").first()).toBeVisible();
  await page.getByRole("checkbox", { name: /I confirm this is my own trip/ }).check();
  await page.getByRole("button", { name: "Save listing" }).click();
  await page.waitForURL(/\/pay$/);
  const payUrl = page.url();
  await expect(page.getByText("You pay")).toBeVisible();
  await expect(page.getByText("$16.00").first()).toBeVisible();

  await page.getByRole("button", { name: /^Pay \$16\.00 and publish$/ }).click();
  await page.waitForURL(/\/dev\/checkout\//);
  await page.getByRole("button", { name: "Simulate a declined card" }).click();
  await page.waitForURL(/\/pay/);
  await expect(page.getByText(/didn’t go through/)).toBeVisible();
  await page.goto("/dashboard/listings");
  await expect(page.getByText(/Awaiting payment|Payment failed/).first()).toBeVisible();

  await page.goto(payUrl);
  await page.getByRole("button", { name: /^Pay \$16\.00 and publish$/ }).click();
  await page.waitForURL(/\/dev\/checkout\//);
  await page.getByRole("button", { name: "Pay $16.00 (test)" }).click();
  await page.waitForURL(/\/dashboard\/payments\//);
  // 20 kg from an account under 3 days old: the starter risk rule holds it for review.
  await expect(page.getByText("Payment received. Your listing is being reviewed.")).toBeVisible();

  // An admin approves it from the moderation queue, then it's live.
  await signIn(page, "admin");
  await page.goto("/admin/moderation");
  const item = page.locator("main li").filter({ hasText: tag });
  await item.getByRole("button", { name: "Approve" }).click();
  await item.getByRole("button", { name: "Approve" }).click();
  await expect(page.getByText(/Approved\. The listing is live/)).toBeVisible();
  await signIn(page, "publisher");
  await page.goto("/dashboard/listings");
  const href = (await page
    .locator("main li")
    .filter({ hasText: "Birmingham" })
    .filter({ hasText: "Live" })
    .getByRole("link", { name: "View" })
    .first()
    .getAttribute("href"))!;
  expect(href).toMatch(/^\/listings\//);

  // A visitor sees the listing and only the email contact the publisher chose.
  await page.request.post("/api/auth/sign-out", { headers: { origin: "http://localhost:3100" } });
  await page.goto(href);
  await expect(page.getByRole("heading", { name: /Birmingham.*Abuja/ })).toBeVisible();
  await expect(page.getByText("The traveller can be contacted by Email.")).toBeVisible();
  await page.getByRole("button", { name: "Show contact details" }).click();
  await expect(page.getByRole("link", { name: /Send an email/ })).toBeVisible();
  await expect(page.getByRole("link", { name: /WhatsApp|Call/ })).toHaveCount(0);
  await expect(page.getByText("pat.trips@example.test")).toBeVisible();
  // Contact details aren't in the page HTML before they're requested.
  const html = await (await page.request.get(href)).text();
  expect(html).not.toContain("pat.trips@example.test");
});

// §17.11 pause, edit, renew ("post again") and remove your own listing.
test("a publisher can pause, resume, edit and remove their listing", async ({ page }) => {
  // A capacity unique to this run identifies the card on the dashboard.
  const kg = `${1 + Math.floor(Math.random() * 18)}.${1 + Math.floor(Math.random() * 9)}`;
  await signIn(page, "publisher");
  const href = await publishListing(page, {
    ...trip,
    from: ["United Kingdom", "Leeds"],
    kg,
    price: "10",
    email: "pat.leeds@example.test",
  });
  await page.goto("/dashboard/listings");
  const card = page
    .locator("main li")
    .filter({ hasText: "Leeds" })
    .filter({ hasText: `${kg} kg` });

  await card.getByRole("button", { name: "Pause" }).click();
  await expect(card.getByText("Paused")).toBeVisible();
  await page.request.post("/api/auth/sign-out", { headers: { origin: "http://localhost:3100" } });
  await page.goto(href);
  await expect(
    page.getByText(/paused|isn’t available|not found|isn't here/i).first(),
  ).toBeVisible();

  await signIn(page, "publisher");
  await page.goto("/dashboard/listings");
  await card.getByRole("button", { name: "Resume" }).click();
  await expect(card.getByText("Live")).toBeVisible();

  await card.getByRole("link", { name: "Edit" }).click();
  await page.getByLabel("Airline (optional)").fill("Test Air");
  await page.getByRole("checkbox", { name: /I confirm this is my own trip/ }).check();
  await page.getByRole("button", { name: "Save changes" }).click();
  await page.waitForURL(/\/dashboard\/listings\?saved=1/);
  await page.goto(href);
  await expect(page.getByText("Test Air")).toBeVisible();

  await page.goto("/dashboard/listings");
  await card.getByRole("button", { name: "Remove" }).click();
  await card.getByRole("button", { name: "Yes, remove" }).click();
  await expect(card.getByText("Removed")).toBeVisible();

  // A removed or expired trip can be posted again from a copy.
  await card.getByRole("link", { name: "Post again" }).click();
  await expect(page.getByLabel("Departure city", { exact: true })).toHaveValue(/Leeds/);
});
