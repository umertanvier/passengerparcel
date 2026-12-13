import type { Page, Response } from "@playwright/test";
import {
  continueStep,
  expect,
  fillListingForm,
  isoDaysAhead,
  openStep,
  signIn,
  signOut,
  test,
} from "./helpers";

/** Not the form’s example number, which is in the page scripts. */
const NUMBER = "+44 7912 583946";
const DIGITS = /7912\s?583946/;
const trip = {
  from: ["United Kingdom", "Leeds"] as [string, string],
  to: ["Ghana", "Accra"] as [string, string],
  deadline: isoDaysAhead(20),
  kg: "5",
  price: "100",
  messaging: true,
};
const PHONE = "Phone Number (Optional)";
const DISPLAY = "Display my phone number on this listing";

/** Creates, pays for (test checkout) and publishes a listing. Returns its ID and public address. */
async function publish(page: Page, day: number, phone?: { number: string; show: boolean }) {
  await page.goto("/dashboard/listings/new");
  await fillListingForm(page, { ...trip, departure: isoDaysAhead(day) });
  if (phone) {
    await openStep(page, "Contact");
    const toggle = page.getByRole("checkbox", { name: DISPLAY });
    await expect(toggle).not.toBeChecked();
    await page.getByLabel(PHONE).fill(phone.number);
    await expect(toggle).not.toBeChecked(); // Off until the owner turns it on.
    if (phone.show) await toggle.check();
    await continueStep(page);
  }
  await page.getByRole("checkbox", { name: /I confirm this is my own trip/ }).check();
  await page.getByRole("button", { name: "Save listing" }).click();
  await page.waitForURL(/\/pay$/);
  const id = page.url().split("/").at(-2)!;
  await page.getByRole("button", { name: /^Pay .* and publish$/ }).click();
  await page.waitForURL(/\/dev\/checkout\//);
  await page.getByRole("button", { name: /^Pay .* \(test\)$/ }).click();
  await page.waitForURL(/\/dashboard\/payments\//);
  const view = page.getByRole("link", { name: /View.*listing/i }).first();
  await expect(view).toBeVisible();
  return { id, path: (await view.getAttribute("href"))! };
}

/** Opens the listing as a signed-out visitor and returns everything the server sent. */
async function visit(page: Page, path: string) {
  await signOut(page);
  const bodies: Promise<string>[] = [];
  const collect = (r: Response) => {
    if (/html|json|x-component|javascript/.test(r.headers()["content-type"] ?? ""))
      bodies.push(r.text().catch(() => ""));
  };
  page.on("response", collect);
  await page.goto(path, { waitUntil: "networkidle" });
  const reveal = page.getByRole("button", { name: "Show contact details" });
  const canReveal = (await reveal.count()) > 0;
  if (canReveal) {
    await reveal.click();
    await expect(reveal).toHaveCount(0);
  }
  page.off("response", collect);
  return { canReveal, sent: (await Promise.all(bodies)).join("\n") + (await page.content()) };
}

async function expectHidden(page: Page, path: string) {
  const { canReveal, sent } = await visit(page, path);
  expect(canReveal).toBe(false); // This trip's only other contact is website messaging.
  expect(sent).not.toMatch(DIGITS);
  expect(sent).not.toMatch(/privatePhone|private_phone/);
}

async function expectShown(page: Page, path: string) {
  const { canReveal, sent } = await visit(page, path);
  expect(canReveal).toBe(true);
  expect(sent).toMatch(DIGITS); // So the same check in expectHidden means something.
  const call = page.getByRole("link", { name: /Call/ });
  await expect(call).toHaveAttribute("href", "tel:+447912583946");
  await expect(call).toContainText(DIGITS);
}

async function edit(page: Page, id: string, change: (page: Page) => Promise<void>) {
  await signIn(page, "publisher");
  await page.goto(`/dashboard/listings/${id}/edit`);
  await openStep(page, "Contact");
  await change(page);
  await openStep(page, "Review");
  await page.getByRole("checkbox", { name: /I confirm this is my own trip/ }).check();
  await page.getByRole("button", { name: "Save changes" }).click();
  await page.waitForURL(/\/dashboard\/listings\?saved=1/);
}

test("a listing can be published without a phone number", async ({ page }) => {
  await signIn(page, "publisher");
  const { path } = await publish(page, 21);
  await expectHidden(page, path);
});

test("a phone number is hidden by default, and the owner can show and hide it later", async ({
  page,
}) => {
  test.setTimeout(120_000);
  await signIn(page, "publisher");
  const { id, path } = await publish(page, 22, { number: NUMBER, show: false });
  await expectHidden(page, path);

  await edit(page, id, async (p) => {
    await expect(p.getByLabel(PHONE)).toHaveValue("+447912583946");
    await p.getByRole("checkbox", { name: DISPLAY }).check();
  });
  await expectShown(page, path);

  await edit(page, id, (p) => p.getByRole("checkbox", { name: DISPLAY }).uncheck());
  await expectHidden(page, path);
});

test("a phone number is shown when its owner turns display on", async ({ page }) => {
  await signIn(page, "publisher");
  const { path } = await publish(page, 23, { number: NUMBER, show: true });
  await expectShown(page, path);
});

test("phone numbers appear nowhere else in an account", async ({ page }) => {
  for (const path of ["/register", "/sign-in"]) {
    await page.goto(path);
    await expect(page.locator("main")).not.toContainText(/phone|SMS|text code|WhatsApp/i);
    await expect(page.locator('input[type="tel"]')).toHaveCount(0);
  }
  await signIn(page, "member");
  for (const path of ["/dashboard", "/dashboard/profile", "/dashboard/security"]) {
    await page.goto(path);
    await expect(page.locator("main").getByRole("heading", { level: 1 })).toBeVisible();
    await expect(page.locator("main")).not.toContainText(/phone|SMS|text code|WhatsApp/i);
    await expect(page.locator('input[type="tel"]')).toHaveCount(0);
  }
  await page.goto("/dashboard/listings/new");
  await expect(page.locator('input[type="tel"]')).toHaveCount(1);
});
