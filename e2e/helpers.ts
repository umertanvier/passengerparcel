import { readFileSync } from "node:fs";
import path from "node:path";
import { test as base, expect, type BrowserContext, type Page } from "@playwright/test";

type Account = { email: string; password: string; name: string };
export type AccountKey = "admin" | "publisher" | "member" | "suspect";

let cached: Record<AccountKey, Account> | null = null;
/** Accounts created by scripts/e2e-prepare.ts (random passwords, never printed). */
export function account(key: AccountKey): Account {
  cached ??= JSON.parse(readFileSync(path.resolve(".data/e2e-accounts.json"), "utf8"));
  return cached![key];
}

let ipCounter = 0;
/**
 * Each test acts as a different visitor (its own IP address), as real users
 * would, so per-visitor rate limits don't carry over between tests.
 */
export const test = base.extend<{ visitor: void; cspGuard: void }>({
  visitor: [
    async ({ context }, use) => {
      ipCounter += 1;
      await context.setExtraHTTPHeaders({
        "x-forwarded-for": `203.0.113.${((Date.now() / 1000 + ipCounter) % 250) | 0}`,
      });
      await use();
    },
    { auto: true },
  ],
  /** Fails any test in which the browser blocked something under the Content Security Policy. */
  cspGuard: [
    async ({ context }, use) => {
      const violations: string[] = [];
      const watch = (p: Page) =>
        p.on("console", (m) => {
          if (/Content Security Policy|Refused to (load|execute|connect|frame)/i.test(m.text())) {
            violations.push(`${p.url()}: ${m.text()}`);
          }
        });
      context.pages().forEach(watch);
      context.on("page", watch);
      await use();
      expect(violations, violations.join("\n")).toEqual([]);
    },
    { auto: true },
  ],
});
export { expect };

export async function signIn(page: Page, key: AccountKey) {
  const a = account(key);
  const res = await page.request.post("/api/auth/sign-in/email", {
    data: { email: a.email, password: a.password },
    headers: { origin: "http://localhost:3100" },
  });
  expect(res.ok(), `sign in as ${key}: ${res.status()} ${await res.text()}`).toBeTruthy();
}

export async function signOut(page: Page) {
  await page.request.post("/api/auth/sign-out", { headers: { origin: "http://localhost:3100" } });
}

/** Links and text of the newest email in the dev mailbox matching `to` and `subject`. */
export async function latestEmail(context: BrowserContext, to: string, subject: RegExp) {
  const page = await context.newPage();
  try {
    for (let attempt = 0; attempt < 10; attempt++) {
      await page.goto("/dev/mailbox");
      const found = await page.evaluate(
        ({ to, subject }) => {
          for (const li of document.querySelectorAll("main ul > li")) {
            const head = li.querySelector("p")?.textContent ?? "";
            if (!li.textContent?.includes(`To ${to}`) || !new RegExp(subject).test(head)) continue;
            const doc = new DOMParser().parseFromString(
              li.querySelector("iframe")?.getAttribute("srcdoc") ?? "",
              "text/html",
            );
            return {
              subject: head,
              text: doc.body.innerText,
              links: [...doc.querySelectorAll("a")].map((a) => a.getAttribute("href") ?? ""),
            };
          }
          return null;
        },
        { to, subject: subject.source },
      );
      if (found) return found;
      await page.waitForTimeout(500);
    }
    throw new Error(`No email to ${to} matching ${subject}`);
  } finally {
    await page.close();
  }
}

/** The newest development text-message code sent to a number. */
export async function latestTextCode(context: BrowserContext, e164: string) {
  const page = await context.newPage();
  try {
    await page.goto("/dev/mailbox");
    const body = await page
      .locator("section", { hasText: "Text messages" })
      .locator("li", { hasText: `To ${e164}` })
      .first()
      .innerText();
    return body.match(/\b\d{6}\b/)![0];
  } finally {
    await page.close();
  }
}

export const isoDaysAhead = (days: number) =>
  new Date(Date.now() + days * 86_400_000).toISOString().slice(0, 10);

/** Picks a city in the listing form's autocomplete. */
export async function chooseCity(page: Page, label: string, name: string) {
  const input = page.getByLabel(label, { exact: true });
  await input.click();
  await input.fill(name);
  await page.getByRole("option", { name, exact: true }).first().click();
}

export type ListingFormOptions = {
  from: [country: string, city: string];
  to: [country: string, city: string];
  departure: string;
  deadline: string;
  kg: string;
  price: string;
  currency?: "USD" | "CAD";
  email?: string;
  messaging?: boolean;
  description?: string;
};

/** Moves the listing form on to its next step. */
export async function continueStep(page: Page) {
  await page.getByRole("button", { name: "Continue" }).click();
}

/** Opens a step of the listing form from the step list, e.g. "Trip details". */
export async function openStep(page: Page, title: string) {
  await page.getByRole("button", { name: new RegExp(`^(\\d+ )?${title} \\(step`) }).click();
}

/**
 * Fills the "new listing" form, step by step, and stops on the Review step.
 * Leaves the final checkbox and submit to the caller.
 */
export async function fillListingForm(page: Page, o: ListingFormOptions) {
  await page.getByLabel("Departure country").selectOption({ label: o.from[0] });
  await chooseCity(page, "Departure city", o.from[1]);
  await page.getByLabel("Destination country").selectOption({ label: o.to[0] });
  await chooseCity(page, "Destination city", o.to[1]);
  await continueStep(page);
  await page.getByLabel("Departure date").fill(o.departure);
  await page.getByLabel("Last day for enquiries").fill(o.deadline);
  await continueStep(page);
  await page.getByLabel("Available space (kg)").fill(o.kg);
  await page.getByLabel("Price per kg").fill(o.price);
  await page.getByLabel("Currency").selectOption(o.currency ?? "USD");
  await continueStep(page);
  if (o.description) await page.getByLabel("Description (optional)").fill(o.description);
  await continueStep(page);
  if (o.email) {
    await page.getByRole("checkbox", { name: "Email", exact: true }).check();
    await page.getByRole("textbox", { name: "Email address" }).fill(o.email);
    await page.getByRole("checkbox", { name: /show my email address/ }).check();
  }
  if (o.messaging) {
    await page.getByRole("checkbox", { name: /^Website messaging/ }).check();
    await page.getByRole("checkbox", { name: /receive messages about this listing/ }).check();
  }
  await continueStep(page);
}

/** Creates a listing through the form and pays with the test checkout. Returns its public path. */
export async function publishListing(page: Page, o: ListingFormOptions) {
  await page.goto("/dashboard/listings/new");
  await fillListingForm(page, o);
  await page.getByRole("checkbox", { name: /I confirm this is my own trip/ }).check();
  await page.getByRole("button", { name: "Save listing" }).click();
  await page.waitForURL(/\/dashboard\/listings\/[^/]+\/pay$/);
  await page.getByRole("button", { name: /^Pay .* and publish$/ }).click();
  await page.waitForURL(/\/dev\/checkout\//);
  await page.getByRole("button", { name: /^Pay .* \(test\)$/ }).click();
  await page.waitForURL(/\/dashboard\/payments\//);
  await expect(page.getByText("Your listing is live")).toBeVisible();
  return (await page.getByRole("link", { name: "View listing" }).getAttribute("href"))!;
}

/** A short token that makes test data unique, so tests can be re-run on the same database. */
export const runId = () => Math.random().toString(36).slice(2, 8);

export const ORIGIN = "http://localhost:3100";
export const CRON_SECRET = "e2e-cron-secret-not-for-production";
