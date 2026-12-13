import { describe, expect, it } from "vitest";
import { helpSearchEntries, officialSources, popularSearches } from "@/content/travel-help";
import { searchHelp, words } from "@/lib/help-search";

const find = (q: string) => searchHelp(helpSearchEntries, q);

describe("Travel Help search", () => {
  it("puts the obvious topic first", () => {
    expect(find("lost luggage")[0].href).toBe("#delayed-or-lost-luggage");
    expect(find("power bank")[0].href).toBe("#cabin-or-checked");
    expect(find("transit visa")[0].href).toBe("#connecting-flights");
    expect(find("sim")[0].href).toBe("#staying-connected");
    expect(find("price per kg")[0].href).toBe("#reading-a-listing");
  });

  it("understands questions, plurals, accents and small typos", () => {
    expect(find("what do I do if my bag is lost?")[0].href).toBe("#delayed-or-lost-luggage");
    expect(find("battery")).toEqual(find("batteries"));
    expect(find("pasport").some((r) => r.href === "#documents")).toBe(true);
    expect(words("Café – don’t")).toEqual(["cafe", "dont"]);
  });

  it("needs every word to match, and returns nothing for an empty search", () => {
    expect(find("luggage zzzzz")).toEqual([]);
    expect(find("   ")).toEqual([]);
    expect(find("?!")).toEqual([]);
  });

  it("always has results for the suggested searches", () => {
    for (const p of popularSearches) expect(find(p).length, p).toBeGreaterThan(0);
  });
});

describe("Travel Help content", () => {
  it("has no duplicate anchors, and only https sources", () => {
    const hrefs = helpSearchEntries.map((e) => e.href);
    expect(new Set(hrefs).size).toBe(hrefs.length);
    for (const l of officialSources.flatMap((s) => s.links)) expect(l.url).toMatch(/^https:\/\//);
  });
});
