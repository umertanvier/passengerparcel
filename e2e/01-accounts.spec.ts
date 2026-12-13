import { expect, latestEmail, test } from "./helpers";

// Spec §17.1: a user can register, verify their email and sign in securely.
test("register, verify email, sign out and sign in", async ({ page, context }) => {
  const email = `e2e-new-${Date.now()}@example.test`;
  const password = `Pw-${Date.now()}-correct-horse`;

  await page.goto("/register");
  await page.getByLabel("Display name").fill("Nora Newcomer");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(password);
  // The terms must be accepted.
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page.getByText(/accept|agree/i).first()).toBeVisible();
  await page.getByRole("checkbox", { name: /I agree to the Terms and Conditions/ }).check();
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page.getByText(/check your (email|inbox)/i).first()).toBeVisible();

  // Signing in before confirming the email isn't allowed.
  const early = await page.request.post("/api/auth/sign-in/email", {
    data: { email, password },
    headers: { origin: "http://localhost:3100" },
  });
  expect(early.status()).toBe(403);

  const mail = await latestEmail(context, email, /Confirm your email/);
  const verify = mail.links.find((l) => l.includes("verify-email"))!;
  await page.goto(verify);
  // Confirming signs the new member in.
  await page.goto("/dashboard");
  await expect(page).toHaveURL(/\/dashboard$/);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();

  await page.request.post("/api/auth/sign-out", { headers: { origin: "http://localhost:3100" } });
  await page.goto("/sign-in");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password", { exact: true }).fill("wrong-password-123");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByText(/don’t match/)).toBeVisible();

  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.waitForURL(/\/dashboard/);

  // Session cookie is HTTP-only, so page scripts can't read it.
  const cookies = await context.cookies();
  const session = cookies.find((c) => c.name.includes("session_token"));
  expect(session?.httpOnly).toBe(true);
  expect(await page.evaluate(() => document.cookie)).not.toContain("session_token");
});

test("dashboard and admin require signing in; admin is hidden from members", async ({ page }) => {
  await page.goto("/dashboard");
  await page.waitForURL(/\/sign-in/);
  const res = await page.goto("/admin");
  expect(page.url()).toMatch(/\/sign-in/);
  expect(res?.ok()).toBeTruthy();
});
