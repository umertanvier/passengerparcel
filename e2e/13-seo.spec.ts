import { expect, test } from "./helpers";

/** What search engines see on every page the sitemap offers them. */
test("every page in the sitemap has its own title, description, address and one main heading", async ({
  page,
  request,
}) => {
  test.setTimeout(300_000);
  const xml = await (await request.get("/sitemap.xml")).text();
  const paths = [...xml.matchAll(/<loc>([^<]+)/g)].map((m) => new URL(m[1]).pathname);
  expect(paths.length).toBeGreaterThan(25);

  const titles = new Map<string, string>();
  const descriptions = new Map<string, string>();
  const links = new Set<string>();
  for (const path of paths) {
    await page.goto(path);
    await expect(page.locator("main h1"), path).toHaveCount(1);
    await expect(page.locator('link[rel="canonical"]'), path).toHaveCount(1);
    const seen = await page.evaluate(() => {
      const meta = (key: string) =>
        [...document.querySelectorAll(`meta[name="${key}"], meta[property="${key}"]`)].map(
          (m) => m.getAttribute("content") ?? "",
        );
      const levels = [...document.querySelectorAll("main :is(h1,h2,h3,h4)")].map((h) =>
        Number(h.tagName[1]),
      );
      return {
        title: document.title,
        titles: document.querySelectorAll("head title, body > title").length,
        description: meta("description"),
        robots: meta("robots"),
        og: [meta("og:title"), meta("og:description"), meta("og:url"), meta("og:image")],
        canonical: document.querySelector<HTMLLinkElement>('link[rel="canonical"]')!.href,
        skipped: levels.some((l, i) => i > 0 && l > levels[i - 1] + 1),
        noAlt: document.querySelectorAll("img:not([alt])").length,
        links: [...document.querySelectorAll<HTMLAnchorElement>("a[href]")]
          .filter((a) => a.origin === location.origin)
          .map((a) => a.pathname),
      };
    });
    expect(seen.titles, path).toBe(1);
    expect(seen.description, path).toHaveLength(1);
    expect(seen.description[0].length, path).toBeGreaterThan(70);
    expect(seen.robots.join(), path).not.toContain("noindex");
    expect(new URL(seen.canonical).pathname, path).toBe(path);
    expect(new URL(seen.og[2][0]).pathname, path).toBe(path);
    expect(seen.title, path).toContain(seen.og[0][0]);
    expect(seen.og[1], path).toEqual(seen.description);
    expect(seen.og[3][0], path).toMatch(/\/share\.png$/);
    expect(seen.skipped, `${path} skips a heading level`).toBe(false);
    expect(seen.noAlt, path).toBe(0);
    expect(titles.get(seen.title), `same title as ${path}`).toBeUndefined();
    expect(descriptions.get(seen.description[0]), `same description as ${path}`).toBeUndefined();
    titles.set(seen.title, path);
    descriptions.set(seen.description[0], path);
    seen.links.forEach((l) => links.add(l));
  }
  // Follows redirects (signed-in pages lead to sign-in).
  for (const link of links) expect((await request.get(link)).status(), link).toBe(200);
  expect((await request.get("/share.png")).headers()["content-type"]).toBe("image/png");
});

test("search results stay out of search engines, but Explore itself stays in", async ({ page }) => {
  const robots = page.locator('meta[name="robots"]');
  for (const query of ["?from=London", "?to=Lagos&sort=price_low", "?page=2"]) {
    await page.goto(`/explore${query}`);
    await expect(robots.first()).toHaveAttribute("content", "noindex, follow");
    await expect(page.locator('link[rel="canonical"]')).toHaveCount(0);
  }
  // A tracking tag isn't a search.
  await page.goto("/explore?utm_source=newsletter");
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", /\/explore$/);
  await expect(robots).toHaveCount(0);
  await expect(
    page.getByRole("heading", { name: "What a luggage space listing tells you" }),
  ).toBeVisible();
});

test("parcel requests are in the sitemap, with breadcrumbs for search results", async ({
  page,
  request,
}) => {
  const xml = await (await request.get("/sitemap.xml")).text();
  const requests = [...xml.matchAll(/<loc>([^<]+\/parcels\/[^<]+)/g)].map(
    (m) => new URL(m[1]).pathname,
  );
  expect(requests.length).toBeGreaterThan(0);

  await page.goto(requests[0]);
  const data = JSON.parse(
    (await page.locator('script[type="application/ld+json"]').first().textContent()) ?? "{}",
  );
  expect(data["@type"]).toBe("BreadcrumbList");
  expect(data.itemListElement.map((i: { name: string }) => i.name).slice(0, 2)).toEqual([
    "Home",
    "Parcel requests",
  ]);
  expect(new URL(data.itemListElement[2].item).pathname).toBe(requests[0]);

  await page.goto("/");
  await expect(page).toHaveTitle("Find luggage space or post a parcel request · PassengerParcel");
});
