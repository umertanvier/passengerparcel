import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it, vi } from "vitest";
import { INDEXNOW_KEY, indexNowBody, submitToIndexNow } from "@/lib/indexnow";
import { breadcrumbs, siteGraph } from "@/lib/structured-data";

describe("structured data", () => {
  it("numbers breadcrumbs from the home page, with full addresses", () => {
    const list = breadcrumbs([{ name: "Travel Help", path: "/help" }]).itemListElement;
    expect(list.map((i) => [i.position, i.name])).toEqual([
      [1, "Home"],
      [2, "Travel Help"],
    ]);
    for (const i of list) expect(i.item).toMatch(/^https?:\/\//);
  });

  it("claims no ratings, offers or verification", () => {
    expect(JSON.stringify(siteGraph())).not.toMatch(/rating|review|offer|verified/i);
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
