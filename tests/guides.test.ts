import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it, vi } from "vitest";
import { guideList, guidePaths, routeList } from "@/content/guides";
import { publicPage } from "@/lib/analytics";
import { INDEXNOW_KEY, indexNowBody, submitToIndexNow } from "@/lib/indexnow";
import { buildSitemap } from "@/lib/sitemap";
import { article, breadcrumbs, siteGraph } from "@/lib/structured-data";

const all = [...guideList, ...routeList];

describe("guides and route pages", () => {
  it("each have their own title, description and address", () => {
    for (const key of ["path", "title", "heading", "description"] as const)
      expect(new Set(all.map((g) => g[key])).size, key).toBe(all.length);
    for (const g of all) {
      expect(g.description.length, g.path).toBeGreaterThan(70);
      expect(g.description.length, g.path).toBeLessThanOrEqual(170);
    }
  });

  it("are in the sitemap with the day they were checked, and known to analytics", () => {
    const entries = buildSitemap("https://example.com", []);
    for (const g of guidePaths) {
      const entry = entries.find((e) => new URL(e.url).pathname === g.path);
      expect(entry?.lastModified, g.path).toEqual(new Date(`${g.checked}T00:00:00Z`));
      expect(publicPage(g.path), g.path).not.toBeNull();
    }
    expect(entries.find((e) => e.url.endsWith("/how-it-works"))).not.toHaveProperty("lastModified");
  });

  it("give a source for every option on a route, and never promise delivery or safety", () => {
    for (const r of routeList) {
      expect(r.options.length, r.path).toBeGreaterThanOrEqual(3);
      for (const o of r.options) expect(o.source.url, o.name).toMatch(/^(https:\/\/|\/guides\/)/);
    }
    expect(JSON.stringify(all)).not.toMatch(/guarantee|safe delivery|verified|trusted|insured/i);
  });
});

describe("structured data", () => {
  it("numbers breadcrumbs from the home page, with full addresses", () => {
    const list = breadcrumbs([{ name: "Guides", path: "/guides" }]).itemListElement;
    expect(list.map((i) => [i.position, i.name])).toEqual([
      [1, "Home"],
      [2, "Guides"],
    ]);
    for (const i of list) expect(i.item).toMatch(/^https?:\/\//);
  });

  it("claims no ratings, offers or verification", () => {
    const a = article({ ...guideList[0], updated: guideList[0].checked });
    expect(JSON.stringify([siteGraph(), a])).not.toMatch(/rating|review|offer|verified/i);
  });
});

describe("IndexNow", () => {
  it("serves the key it signs with", () => {
    expect(readFileSync(path.resolve(`public/${INDEXNOW_KEY}.txt`), "utf8")).toBe(INDEXNOW_KEY);
    expect(indexNowBody("https://example.com", ["/a", "/a", "/b"])).toEqual({
      host: "example.com",
      key: INDEXNOW_KEY,
      keyLocation: `https://example.com/${INDEXNOW_KEY}.txt`,
      urlList: ["https://example.com/a", "https://example.com/b"],
    });
  });

  it("sends nothing from a site without https, or when nothing changed", async () => {
    const send = vi.fn();
    await submitToIndexNow("http://localhost:3000", ["/"], send);
    await submitToIndexNow("https://example.com", [], send);
    expect(send).not.toHaveBeenCalled();
  });

  it("never throws, so the daily job can't fail because of it", async () => {
    const down = vi.fn().mockRejectedValue(new Error("offline"));
    expect(await submitToIndexNow("https://example.com", ["/"], down)).toEqual({
      sent: 0,
      status: null,
    });
    const ok = vi.fn().mockResolvedValue({ ok: true, status: 202 });
    expect(await submitToIndexNow("https://example.com", ["/"], ok)).toEqual({
      sent: 1,
      status: 202,
    });
  });
});
