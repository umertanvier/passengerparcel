import { afterEach, describe, expect, it, vi } from "vitest";
import robots from "@/app/robots";
import { buildSitemap } from "@/lib/sitemap";
import { footerNav } from "@/config/brand.config";

describe("robots", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("blocks all crawling outside production", () => {
    vi.stubEnv("APP_ENV", "development");
    expect(robots().rules).toEqual({ userAgent: "*", disallow: "/" });
  });

  it("allows public pages and lists the sitemap in production", () => {
    vi.stubEnv("APP_ENV", "production");
    const result = robots();
    expect(result.rules).toMatchObject({ allow: "/" });
    expect(result.sitemap).toMatch(/\/sitemap\.xml$/);
  });
});

describe("sitemap", () => {
  it("includes every footer page (without ?queries and #anchors)", () => {
    const urls = buildSitemap("https://example.com", []).map((e) => new URL(e.url).pathname);
    const footerPaths = footerNav.flatMap((g) => g.items.map((i) => i.href.split(/[?#]/)[0]));
    for (const path of footerPaths) expect(urls).toContain(path);
  });

  it("adds live listings with their last update", () => {
    const updatedAt = new Date("2027-01-01T00:00:00Z");
    const entries = buildSitemap("https://example.com", [
      { slug: "karachi-to-london-x", updatedAt },
    ]);
    expect(entries.at(-1)).toMatchObject({
      url: "https://example.com/listings/karachi-to-london-x",
      lastModified: updatedAt,
    });
  });

  it("adds live parcel requests with their last update", () => {
    const updatedAt = new Date("2027-01-02T00:00:00Z");
    const entries = buildSitemap(
      "https://example.com",
      [],
      undefined,
      [],
      [{ slug: "parcel-london-to-lagos-x", updatedAt }],
    );
    expect(entries).toContainEqual(
      expect.objectContaining({
        url: "https://example.com/parcels/parcel-london-to-lagos-x",
        lastModified: updatedAt,
      }),
    );
  });
});
