import { describe, expect, it } from "vitest";
import {
  CONSENT_DAYS,
  decodeConsent,
  encodeConsent,
  publicPage,
  safeReferrer,
} from "@/lib/analytics";
import { STATIC_PATHS } from "@/lib/sitemap";
import { STARTER_ARTICLES } from "@/server/help/starter-content";

const SITE = "https://www.passengerparcel.com";

describe("pages Google Analytics may be told about", () => {
  it("covers every public page in the sitemap, with a fixed title", () => {
    for (const path of STATIC_PATHS) {
      expect(publicPage(path), path).toEqual({ path, title: expect.any(String) });
    }
    for (const a of STARTER_ARTICLES) {
      expect(publicPage(`/help/${a.slug}`), a.slug).toEqual({
        path: `/help/${a.slug}`,
        title: a.title,
      });
    }
    expect(publicPage("/help/countries/gb")?.path).toBe("/help/countries/gb");
    expect(publicPage("/about/")?.path).toBe("/about");
    // Anything can be typed after /routes/, so every route is reported under one name.
    expect(publicPage("/routes/canada-to-pakistan")).toEqual({
      path: "/routes/route",
      title: "Route",
    });
  });

  it("never reports private pages", () => {
    for (const path of [
      "/sign-in",
      "/register",
      "/verify-email",
      "/forgot-password",
      "/reset-password",
      "/alerts/unsubscribe",
      "/contact/ticket/secret-token",
      "/dashboard",
      "/dashboard/messages/123",
      "/dashboard/payments/123",
      "/admin",
      "/admin/users/123",
      "/dev/mailbox",
      "/api/health",
      "/legal/someone@example.com",
      "/something-new",
    ]) {
      expect(publicPage(path), path).toBeNull();
    }
  });

  it("groups addresses that could hold anything under one name", () => {
    expect(publicPage("/listings/london-lagos-2026-12-24-ab12")).toEqual({
      path: "/listings",
      title: "Listing",
    });
    expect(publicPage("/listings/someone@example.com")?.path).toBe("/listings");
    expect(publicPage("/help/someone@example.com")).toEqual({
      path: "/help/article",
      title: "Travel Help: article",
    });
    expect(publicPage("/help/countries/+447912583946")).toBeNull();
  });
});

describe("where the visitor came from", () => {
  it("keeps only the name of another website", () => {
    expect(safeReferrer(SITE, null, "https://mail.example.com/inbox?user=a@b.com#x")).toBe(
      "https://mail.example.com/",
    );
    expect(safeReferrer(SITE, null, "https://user:pass@example.com/x")).toBe(
      "https://example.com/",
    );
  });

  it("never passes on an address from this site, apart from a public page", () => {
    for (const ref of ["", "nonsense", "android-app://x/y", `${SITE}/verify-email?email=a@b.com`]) {
      expect(safeReferrer(SITE, null, ref), ref).toBe(`${SITE}/`);
    }
    expect(safeReferrer(SITE, publicPage("/help"), `${SITE}/reset-password?token=x`)).toBe(
      `${SITE}/help`,
    );
  });
});

describe("the saved cookie choice", () => {
  const now = Date.UTC(2026, 11, 14);
  it("is remembered, then asked for again", () => {
    for (const choice of ["granted", "denied"] as const) {
      const saved = encodeConsent(choice, now);
      expect(decodeConsent(saved, now + 1000)).toBe(choice);
      expect(decodeConsent(saved, now + CONSENT_DAYS * 86_400_000)).toBeNull();
    }
  });

  it("is never taken as yes when missing, damaged or from the future", () => {
    for (const raw of [
      null,
      "",
      "granted",
      "{",
      "null",
      '{"choice":"granted"}',
      '{"choice":"yes","at":1}',
      JSON.stringify({ choice: "granted", at: now + 10 * 86_400_000 }),
    ]) {
      expect(decodeConsent(raw, now), String(raw)).toBeNull();
    }
  });
});
