import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { STATIC_PATHS } from "@/lib/sitemap";
import { STARTER_ARTICLES } from "@/server/help/starter-content";

const text = readFileSync(path.resolve("public/llms.txt"), "utf8");
const links = [...text.matchAll(/\]\((https?:\/\/[^)]+)\)/g)].map((m) => new URL(m[1]));

describe("/llms.txt", () => {
  it("follows the llms.txt layout: a title, then a one-paragraph summary", () => {
    const lines = text.split("\n");
    expect(lines[0]).toBe("# PassengerParcel");
    expect(lines[2]).toMatch(/^> \S/);
    expect(text.match(/^# /gm)).toHaveLength(1);
  });

  it("links only to public pages that exist, at their canonical address", () => {
    const pages = new Set([...STATIC_PATHS, ...STARTER_ARTICLES.map((a) => `/help/${a.slug}`)]);
    expect(links.length).toBeGreaterThan(15);
    for (const url of links) {
      expect(url.origin, url.href).toBe("https://www.passengerparcel.com");
      expect(url.search + url.hash, url.href).toBe("");
      expect(pages.has(url.pathname), url.href).toBe(true);
    }
    expect(new Set(links.map((u) => u.href)).size).toBe(links.length);
  });

  it("names no private, signed-in or token pages", () => {
    expect(text).not.toMatch(
      /\/(admin|dashboard|api|sign-in|register|listings|contact\/ticket|dev)\b/,
    );
  });
});
