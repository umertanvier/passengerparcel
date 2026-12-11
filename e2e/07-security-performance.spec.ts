import { expect, test } from "./helpers";

test("pages send security headers and hide the framework", async ({ page }) => {
  for (const path of ["/", "/explore", "/help", "/sign-in"]) {
    const res = await page.request.get(path);
    const h = res.headers();
    expect(h["content-security-policy"], path).toContain("frame-ancestors 'none'");
    expect(h["x-content-type-options"], path).toBe("nosniff");
    expect(h["x-frame-options"], path).toBe("DENY");
    expect(h["referrer-policy"], path).toBe("strict-origin-when-cross-origin");
    expect(h["permissions-policy"], path).toContain("camera=()");
    expect(h["x-powered-by"], path).toBeUndefined();
  }
});

test("errors don't leak internals", async ({ page }) => {
  // Listing pages stream, so a missing one keeps status 200 but shows the
  // not-found page with a noindex tag (Next.js docs: not-found.md).
  await page.goto("/listings/does-not-exist-123");
  await expect(page.locator('meta[name="robots"][content*="noindex"]').first()).toBeAttached();
  const text = await page.locator("body").innerText();
  expect(text).not.toMatch(/at .*\.(js|ts):\d+|stack|ECONN|postgres|drizzle/i);

  const bad = await page.request.post("/api/auth/sign-in/email", {
    data: { email: "x", password: "" },
    headers: { origin: "http://localhost:3100" },
  });
  expect(bad.status()).toBeGreaterThanOrEqual(400);
  expect(await bad.text()).not.toMatch(/stack|at .*\.js:\d+/i);
});

test("health check reports the database", async ({ page }) => {
  const res = await page.request.get("/api/health");
  expect(res.ok()).toBeTruthy();
  expect(await res.json()).toMatchObject({ status: "ok" });
});

/**
 * Performance budget for first visits on the main public pages: compressed
 * JavaScript and total page weight. Raise deliberately, not by accident.
 */
const BUDGET = { scriptKb: 350, totalKb: 1200 };

test("main pages stay within the performance budget", async ({ page }) => {
  for (const path of ["/", "/explore?from=London&to=Lagos", "/help"]) {
    await page.goto(path);
    await page.waitForLoadState("networkidle");
    const weights = await page.evaluate(() => {
      const entries = performance.getEntriesByType("resource") as PerformanceResourceTiming[];
      const sum = (list: PerformanceResourceTiming[]) =>
        Math.round(list.reduce((n, e) => n + e.transferSize, 0) / 1024);
      const nav = performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming;
      return {
        scriptKb: sum(entries.filter((e) => e.initiatorType === "script")),
        totalKb: sum(entries) + Math.round(nav.transferSize / 1024),
        domContentLoadedMs: Math.round(nav.domContentLoadedEventEnd),
      };
    });
    console.log(`${path}: ${JSON.stringify(weights)}`);
    expect(weights.scriptKb, `${path} JavaScript (KB)`).toBeLessThanOrEqual(BUDGET.scriptKb);
    expect(weights.totalKb, `${path} total (KB)`).toBeLessThanOrEqual(BUDGET.totalKb);
  }
});
