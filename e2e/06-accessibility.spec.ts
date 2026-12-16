import AxeBuilder from "@axe-core/playwright";
import { guidePaths } from "../src/content/guides";
import { legalDocs } from "../src/content/legal";
import { expect, signIn, test, type AccountKey } from "./helpers";

/**
 * Automated accessibility checks (WCAG 2.2 A/AA rules in axe-core). They
 * fail on "serious" and "critical" problems. Automated checks find roughly a
 * third of issues: keyboard and screen-reader testing by a person is still
 * needed before launch (see docs/LAUNCH-CHECKLIST.md).
 */
const PUBLIC = [
  "/",
  "/explore",
  "/explore?from=London&to=Lagos",
  "/explore?from=Tokyo&to=Lima",
  "/how-it-works",
  "/about",
  "/contact",
  "/safety",
  "/guides",
  ...guidePaths.map((g) => g.path),
  "/help",
  "/help/countries/gb",
  "/legal",
  ...legalDocs.map((d) => `/legal/${d.slug}`),
  "/sign-in",
  "/register",
  "/forgot-password",
];

const SIGNED_IN: [AccountKey, string[]][] = [
  [
    "publisher",
    [
      "/dashboard",
      "/dashboard/listings",
      "/dashboard/listings/new",
      "/dashboard/alerts",
      "/dashboard/messages",
      "/dashboard/profile",
    ],
  ],
  [
    "admin",
    [
      "/admin",
      "/admin/moderation",
      "/admin/users",
      "/admin/demand",
      "/admin/revenue",
      "/admin/settings",
      "/admin/help",
      "/admin/support",
      "/admin/audit",
    ],
  ],
];

async function scan(page: import("@playwright/test").Page, path: string) {
  await page.goto(path);
  await page.waitForLoadState("networkidle");
  const results = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
    .analyze();
  const serious = results.violations.filter(
    (v) => v.impact === "serious" || v.impact === "critical",
  );
  const summary = serious.map(
    (v) =>
      `${v.id} (${v.impact}): ${v.help}\n    ${v.nodes
        .slice(0, 3)
        .map((n) => n.target.join(" "))
        .join("\n    ")}`,
  );
  expect.soft(summary, `${path}\n  ${summary.join("\n  ")}`).toEqual([]);
}

test("public pages have no serious accessibility problems", async ({ page }) => {
  test.setTimeout(240_000);
  for (const path of PUBLIC) await scan(page, path);
});

test("a listing page has no serious accessibility problems", async ({ page }) => {
  await page.goto("/explore?from=London&to=Lagos");
  await page.locator("main article").first().getByRole("link").first().click();
  await page.waitForURL(/\/listings\//);
  await scan(page, new URL(page.url()).pathname);
});

for (const [who, paths] of SIGNED_IN) {
  test(`${who} pages have no serious accessibility problems`, async ({ page }) => {
    await signIn(page, who);
    for (const path of paths) await scan(page, path);
  });
}

test("keyboard users can skip to the content and see focus", async ({ page }) => {
  await page.goto("/");
  await page.keyboard.press("Tab");
  const skip = page.getByRole("link", { name: "Skip to content" });
  await expect(skip).toBeFocused();
  await expect(skip).toBeVisible();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/#main$/);
});
