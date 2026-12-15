import { describe, expect, it } from "vitest";
import { articleSeo, articleSeoSlugs, relatedArticles } from "@/content/help-seo";
import { legalDescriptions, legalDocs } from "@/content/legal";
import { countryHelpText, countryInText, pageMetadata } from "@/lib/seo";
import { STARTER_ARTICLES } from "@/server/help/starter-content";

describe("pageMetadata", () => {
  it("shares a page under its own title, description and address", () => {
    const m = pageMetadata({ title: "Safety", description: "What to check.", path: "/safety" });
    expect(m.alternates).toEqual({ canonical: "/safety" });
    expect(m.openGraph).toMatchObject({
      title: "Safety",
      description: "What to check.",
      url: "/safety",
      images: [{ width: 1200, height: 630 }],
    });
  });

  it("gives no canonical to pages search engines should skip", () => {
    expect(pageMetadata({ title: "a", description: "b" }).alternates).toBeUndefined();
  });

  it("doesn't repeat the brand when the title already has it", () => {
    const m = pageMetadata({ title: "About X", description: "b", path: "/about", branded: true });
    expect(m.title).toEqual({ absolute: "About X" });
  });
});

describe("country pages", () => {
  it("uses 'the' only where English does", () => {
    for (const c of ["Netherlands", "United Kingdom", "Philippines", "Cayman Islands"])
      expect(countryInText(c)).toBe(`the ${c}`);
    for (const c of ["Spain", "Ireland", "New Zealand"]) expect(countryInText(c)).toBe(c);
  });

  it("puts a number in the title only when it reaches police, ambulance and fire", () => {
    const all = ["police", "ambulance", "fire"] as const;
    expect(countryHelpText("Spain", [{ number: "112", services: all }]).title).toBe(
      "Emergency number in Spain: 112",
    );
    const separate = countryHelpText("Pakistan", [
      { number: "15", services: ["police"] },
      { number: "1122", services: ["ambulance", "fire"] },
    ]);
    expect(separate.title).toBe("Emergency numbers in Pakistan: police, ambulance and fire");
    expect(separate.description).toContain("15 (police), 1122 (ambulance and fire)");
  });

  it("leaves out numbers that aren't for emergencies, and never invents one", () => {
    const uk = countryHelpText("United Kingdom", [
      { number: "999", services: ["police", "ambulance", "fire"] },
      { number: "111", services: ["medical_advice"] },
    ]);
    expect(`${uk.title} ${uk.description}`).not.toContain("111");
    const none = countryHelpText("Iceland", []);
    expect(`${none.title} ${none.description}`).not.toMatch(/\d/);
  });
});

describe("help articles", () => {
  it("describes every starter article, and links only to real ones", () => {
    const slugs = STARTER_ARTICLES.map((a) => a.slug);
    for (const a of STARTER_ARTICLES) expect(articleSeo(a).title, a.slug).not.toBe(a.title);
    for (const slug of articleSeoSlugs) {
      expect(slugs).toContain(slug);
      for (const r of relatedArticles(slug)) {
        expect(slugs).toContain(r);
        expect(r).not.toBe(slug);
      }
    }
  });

  it("follows an admin who renames an article", () => {
    const a = { slug: "travel-safety", title: "Something new", summary: "About that." };
    expect(articleSeo(a)).toEqual({ title: "Something new", description: "About that." });
  });
});

it("gives every legal document its own search description", () => {
  const all = legalDocs.map((d) => legalDescriptions[d.slug]);
  expect(new Set(all).size).toBe(legalDocs.length);
});
