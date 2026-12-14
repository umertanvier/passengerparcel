import AxeBuilder from "@axe-core/playwright";
import type { BrowserContext, Page } from "@playwright/test";
import { expect, signIn, test } from "./helpers";

/**
 * Cookie consent and Google Analytics. Nothing here reaches Google: the tag is
 * replaced by a stand-in that behaves like the real one at its nosiest. Unless
 * it's switched off, it reports the full address and title by itself when it
 * loads, and whenever the page changes, scrolls, or a form is used. Like the
 * real tag, it starts a moment after loading and loses anything sent earlier.
 */
const ID = "G-E2ETEST000";
const SITE = "http://localhost:3100";

const NOSY_TAG = `(() => {
  const off = () => window["ga-disable-${ID}"] === true;
  let lifetime = 400 * 86400;
  const hit = (p) => {
    if (off()) return;
    document.cookie = "_ga=GA1.1.1.1; path=/; max-age=" + lifetime;
    document.cookie = "_ga_E2ETEST000=GS2.1.s1; path=/; max-age=" + lifetime;
    fetch("https://www.google-analytics.com/g/collect?" + new URLSearchParams(p), { method: "POST", mode: "no-cors" });
  };
  const self = (en) => hit({ en, dl: location.href, dt: document.title, dr: document.referrer });
  const run = (a) => {
    if (a[0] === "set" && a[1].cookie_expires) lifetime = a[1].cookie_expires;
    if (a[0] === "event") hit({ en: a[1], dl: a[2].page_location, dt: a[2].page_title, dr: a[2].page_referrer });
  };
  setTimeout(() => {
    self("auto_page_view");
    window.dataLayer.forEach(run);
    const push = window.dataLayer.push;
    window.dataLayer.push = function (a) { push.call(this, a); run(a); };
    window.dataLayer.push({ event: "gtm.dom" });
  }, 120);
  const pushState = history.pushState;
  history.pushState = function () { const r = pushState.apply(this, arguments); self("auto_page_change"); return r; };
  addEventListener("scroll", () => self("scroll"));
  addEventListener("input", (e) => hit({ en: "form", dl: location.href, value: e.target.value }), true);
  addEventListener("submit", () => self("form_submit"), true);
  addEventListener("click", () => self("click"), true);
})();`;

type Google = { requests: string[]; hits: Record<string, string>[] };

/** Records every request that isn't to the test site, and answers for Google. */
async function watchGoogle(context: BrowserContext): Promise<Google> {
  const seen: Google = { requests: [], hits: [] };
  await context.route(/google|doubleclick/, async (route) => {
    const url = new URL(route.request().url());
    seen.requests.push(url.href);
    if (url.pathname === "/gtag/js") {
      return route.fulfill({ contentType: "text/javascript", body: NOSY_TAG });
    }
    if (url.pathname === "/g/collect") seen.hits.push(Object.fromEntries(url.searchParams));
    return route.fulfill({ status: 204 });
  });
  return seen;
}

const banner = (page: Page) => page.getByRole("region", { name: "Can we use analytics cookies?" });
const accept = (page: Page) => banner(page).getByRole("button", { name: "Accept" }).click();
const reject = (page: Page) => banner(page).getByRole("button", { name: "Reject" }).click();
const gaCookies = async (context: BrowserContext) =>
  (await context.cookies()).map((c) => c.name).filter((n) => n.startsWith("_ga"));
const pages = (g: Google) => g.hits.map((h) => h.dl.replace(SITE, ""));

// A first-time visitor: no choice saved yet.
test.use({ storageState: { cookies: [], origins: [] } });

test("nothing from Google loads before a choice, and both answers look the same", async ({
  page,
  context,
}) => {
  const google = await watchGoogle(context);
  await page.goto("/");
  await expect(banner(page)).toBeVisible();
  await page.getByRole("link", { name: "How It Works" }).first().click();
  await expect(page).toHaveURL(/how-it-works/);
  await page.mouse.wheel(0, 2000);
  await page.waitForTimeout(1500);
  expect(google.requests).toEqual([]);
  expect(await gaCookies(context)).toEqual([]);
  expect(await page.locator('script[src*="google"]').count()).toBe(0);

  const look = (name: string) =>
    banner(page)
      .getByRole("button", { name })
      .evaluate((el) => {
        const s = getComputedStyle(el);
        const { width, height } = el.getBoundingClientRect();
        return [width, height, s.color, s.backgroundColor, s.borderColor, s.fontWeight, s.fontSize];
      });
  expect(await look("Reject")).toEqual(await look("Accept"));

  const axe = await new AxeBuilder({ page })
    .include("section[aria-labelledby=cookie-consent-title]")
    .analyze();
  expect(axe.violations).toEqual([]);
});

test("rejecting means no tracking, and the banner stays away", async ({ page, context }) => {
  const google = await watchGoogle(context);
  await page.goto("/");
  await reject(page);
  await expect(banner(page)).toBeHidden();
  for (const path of ["/explore", "/help", "/about"]) {
    await page.goto(path);
    await page.waitForLoadState("networkidle");
    await expect(banner(page)).toBeHidden();
  }
  expect(google.requests).toEqual([]);
  expect(await gaCookies(context)).toEqual([]);
});

test("accepting reports cleaned public pages once each, across route changes", async ({
  page,
  context,
}) => {
  const google = await watchGoogle(context);
  await page.goto("/explore?from=secret%40example.com&to=Lagos&token=SECRET");
  await accept(page);
  await expect.poll(() => pages(google)).toEqual(["/explore"]);
  // Changing the search changes only the query string: not a new page.
  await page.getByRole("link", { name: "Clear all" }).click();
  await expect(page).toHaveURL(/\/explore$/);
  await page.getByRole("link", { name: "How It Works" }).first().click();
  await expect(page).toHaveURL(/how-it-works/);
  await page.mouse.wheel(0, 2000);
  await page.getByRole("link", { name: "About" }).first().click();
  await expect(page).toHaveURL(/about/);
  await expect.poll(() => pages(google)).toEqual(["/explore", "/how-it-works", "/about"]);

  // Remembered after a full reload.
  await page.goto("/help#staying-connected");
  await expect(banner(page)).toBeHidden();
  await expect.poll(() => pages(google)).toHaveLength(4);
  await page.waitForTimeout(1000);

  expect(google.hits).toEqual([
    { en: "page_view", dl: `${SITE}/explore`, dt: "Explore listings", dr: `${SITE}/` },
    { en: "page_view", dl: `${SITE}/how-it-works`, dt: "How it works", dr: `${SITE}/explore` },
    { en: "page_view", dl: `${SITE}/about`, dt: "About", dr: `${SITE}/how-it-works` },
    { en: "page_view", dl: `${SITE}/help`, dt: "Travel Help Centre", dr: `${SITE}/` },
  ]);
  expect(google.requests.join()).not.toMatch(/secret|Lagos|token/i);
});

test("private pages and typed text are never reported, even after accepting", async ({
  page,
  context,
}) => {
  const google = await watchGoogle(context);
  await page.goto("/");
  await accept(page);
  await expect.poll(() => pages(google)).toEqual(["/"]);

  // Within the site, so Google's tag is loaded and running on these pages.
  await page.evaluate(() => history.pushState(null, "", "/verify-email?email=secret@example.com"));
  await page.evaluate(() => history.pushState(null, "", "/reset-password?token=SECRET"));
  await page.evaluate(() => history.pushState(null, "", "/contact/ticket/SECRET"));
  await page.evaluate(() => history.pushState(null, "", "/about?ref=secret"));
  await expect.poll(() => pages(google)).toEqual(["/", "/about"]);
  // The page before was private, so it isn't named.
  expect(google.hits[1].dr).toBe(`${SITE}/`);

  await page.goto("/");
  await expect.poll(() => google.hits.length).toBe(3);
  await page.getByRole("link", { name: "Sign in" }).first().click();
  await expect(page).toHaveURL(/sign-in/);
  await page.getByLabel("Email").fill("secret@example.com");
  await page.getByLabel("Password", { exact: true }).fill("secret-password-1");
  await page.waitForTimeout(800);

  await signIn(page, "admin");
  const before = google.requests.length;
  for (const path of [
    "/dashboard",
    "/dashboard/messages",
    "/admin",
    "/admin/users?q=secret",
    "/verify-email?email=secret@example.com",
  ]) {
    await page.goto(path);
    await page.waitForLoadState("networkidle");
  }
  // Opened directly, a private page doesn't even load Google's tag.
  expect(google.requests.length).toBe(before);
  expect(google.hits.map((h) => h.en)).toEqual(["page_view", "page_view", "page_view"]);
  expect(google.requests.join()).not.toMatch(/secret/i);
});

test("Cookie settings in the footer changes the choice both ways", async ({ page, context }) => {
  const google = await watchGoogle(context);
  await page.goto("/about");
  await accept(page);
  await expect.poll(() => google.hits.length).toBe(1);
  expect((await gaCookies(context)).sort()).toEqual(["_ga", "_ga_E2ETEST000"]);

  // The Cookie Policy promises 6 months at most.
  for (const c of (await context.cookies()).filter((c) => c.name.startsWith("_ga"))) {
    expect((c.expires - Date.now() / 1000) / 86_400, c.name).toBeLessThanOrEqual(180);
  }

  const settings = page.getByRole("button", { name: "Cookie settings" });
  await settings.click();
  await expect(banner(page)).toBeFocused();
  await expect(banner(page)).toContainText("You accepted analytics cookies.");
  await page.keyboard.press("Escape");
  await expect(banner(page)).toBeHidden();
  await expect(settings).toBeFocused();

  // Changing to "Reject" stops at once, without a reload, and removes the cookies.
  await settings.click();
  await reject(page);
  expect(await gaCookies(context)).toEqual([]);
  const before = google.requests.length;
  await page.getByRole("link", { name: "How It Works" }).first().click();
  await expect(page).toHaveURL(/how-it-works/);
  await page.mouse.wheel(0, 1500);
  await page.goto("/help");
  await page.waitForLoadState("networkidle");
  expect(google.requests.length).toBe(before);
  expect(await gaCookies(context)).toEqual([]);

  await page.getByRole("button", { name: "Cookie settings" }).click();
  await expect(banner(page)).toContainText("You rejected analytics cookies.");
  await accept(page);
  await expect.poll(() => pages(google)).toEqual(["/about", "/help"]);
});

test("rejecting in one tab stops the others", async ({ page, context }) => {
  const google = await watchGoogle(context);
  await page.goto("/about");
  await accept(page);
  await expect.poll(() => google.hits.length).toBe(1);
  const other = await context.newPage();
  await other.goto("/safety");
  await other.getByRole("button", { name: "Cookie settings" }).click();
  await reject(other);
  const before = google.hits.length;
  await page.getByRole("link", { name: "How It Works" }).first().click();
  await expect(page).toHaveURL(/how-it-works/);
  await page.waitForTimeout(800);
  expect(google.hits.length).toBe(before);
});

test("the banner keeps off private pages and fits a small phone", async ({ page }) => {
  await page.goto("/sign-in");
  await page.waitForLoadState("networkidle");
  await expect(banner(page)).toBeHidden();
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto("/");
  await expect(banner(page)).toBeVisible();
  await expect(banner(page).getByRole("button", { name: "Reject" })).toBeInViewport({ ratio: 1 });
  await expect(banner(page).getByRole("button", { name: "Accept" })).toBeInViewport({ ratio: 1 });
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBeLessThanOrEqual(1);
});

test("security headers allow only the Google addresses analytics needs", async ({ page }) => {
  const csp = (await page.request.get("/")).headers()["content-security-policy"];
  expect(csp.match(/https:\/\/[^\s;]*google[^\s;]*/g)).toEqual([
    "https://www.googletagmanager.com",
    "https://www.google-analytics.com",
    "https://region1.google-analytics.com",
  ]);
  expect(csp).toContain("frame-ancestors 'none'");
  expect(csp).not.toContain("*");
});
