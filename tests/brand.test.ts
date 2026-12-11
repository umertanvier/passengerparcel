import { describe, expect, it } from "vitest";
import { brand, footerNav, mainNav } from "@/config/brand.config";

describe("brand config", () => {
  it("defines colours as hex values", () => {
    for (const value of Object.values(brand.colors)) expect(value).toMatch(/^#[0-9a-f]{6}$/i);
  });

  it("links to every legal page required by spec §10.1", () => {
    const hrefs = footerNav.flatMap((g) => g.items.map((i) => i.href));
    for (const page of [
      "/legal/terms",
      "/legal/privacy",
      "/legal/cookies",
      "/legal/prohibited-content",
    ])
      expect(hrefs).toContain(page);
  });

  it("has unique main navigation links", () => {
    const hrefs = mainNav.map((i) => i.href);
    expect(new Set(hrefs).size).toBe(hrefs.length);
  });
});
