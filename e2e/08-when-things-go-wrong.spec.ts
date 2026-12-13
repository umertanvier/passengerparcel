import { expect, fillListingForm, isoDaysAhead, signIn, signOut, test } from "./helpers";

const trip = {
  from: ["United Kingdom", "Birmingham"] as [string, string],
  to: ["Nigeria", "Abuja"] as [string, string],
  departure: isoDaysAhead(50),
  deadline: isoDaysAhead(47),
  kg: "7",
  price: "11",
  messaging: true,
};

test("losing the connection or the session keeps the listing form, and clicks don't repeat it", async ({
  page,
  context,
}) => {
  await signIn(page, "publisher");
  await page.goto("/dashboard/listings");
  const before = await page.getByText("7 kg", { exact: true }).count();
  await page.goto("/dashboard/listings/new");
  await fillListingForm(page, trip);
  await page.getByRole("checkbox", { name: /I confirm this is my own trip/ }).check();
  const save = page.getByRole("button", { name: "Save listing" });

  await context.setOffline(true);
  await save.click();
  await expect(page.getByText(/You seem to be offline. Nothing was sent/)).toBeVisible();
  await context.setOffline(false);

  await signOut(page);
  await save.click();
  await expect(page.getByText(/You’ve been signed out/)).toBeVisible();

  await signIn(page, "publisher");
  await save.evaluate((b: HTMLButtonElement) => {
    b.click();
    b.click();
    b.click();
  });
  await page.waitForURL(/\/pay$/);
  await page.goto("/dashboard/listings");
  await expect(page.getByText("7 kg", { exact: true })).toHaveCount(before + 1);
});

test("signing in without a connection says so and lets you try again", async ({
  page,
  context,
}) => {
  await page.goto("/sign-in");
  await page.getByLabel("Email").fill("someone@example.test");
  await page.getByLabel("Password", { exact: true }).fill("not-a-real-password");
  await context.setOffline(true);
  const submit = page.getByRole("button", { name: "Sign in", exact: true });
  await submit.click();
  await expect(page.getByText(/You seem to be offline/)).toBeVisible();
  await expect(submit).toBeEnabled();
  await context.setOffline(false);
});

test("a dead confirmation link is explained, and members skip the sign-in page", async ({
  page,
}) => {
  await page.goto("/api/auth/verify-email?token=broken&callbackURL=%2Fdashboard%3Fwelcome%3D1");
  await expect(page.getByText(/confirmation link has expired/)).toBeVisible();

  await signIn(page, "member");
  await page.goto("/dashboard?welcome=1&error=INVALID_TOKEN");
  await expect(page.getByRole("heading", { name: /^Hello/ })).toBeVisible();
  await expect(page.getByText(/Your email is confirmed/)).toHaveCount(0);

  await page.goto("/sign-in?next=%2Fdashboard%2Fsaved");
  await page.waitForURL(/\/dashboard\/saved$/);
  await page.goto("/register");
  await page.waitForURL(/\/dashboard$/);
});

test("clicking Send several times at once sends one report", async ({ page }) => {
  await page.goto("/help/travel-insurance", { waitUntil: "networkidle" });
  await page.getByRole("button", { name: "Report outdated information" }).click();
  await page.getByLabel("Details").fill("One of the links goes to an old page.");
  let sent = 0;
  page.on("request", (r) => {
    if (r.headers()["next-action"]) sent += 1;
  });
  await page.getByRole("button", { name: "Send", exact: true }).evaluate((b: HTMLButtonElement) => {
    b.click();
    b.click();
    b.click();
  });
  await expect(page.getByText(/Our team will check it/)).toBeVisible();
  expect(sent).toBe(1);
});
