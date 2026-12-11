import { describe, expect, it } from "vitest";
import { contentSecurityPolicy, securityHeaders } from "@/config/security-headers";

const keys = (h: { key: string }[]) => h.map((x) => x.key);

describe("security headers", () => {
  it("sends HSTS and upgrade-insecure-requests only over HTTPS", () => {
    const prod = securityHeaders({ development: false, https: true });
    expect(keys(prod)).toContain("Strict-Transport-Security");
    expect(contentSecurityPolicy({ development: false, https: true })).toContain(
      "upgrade-insecure-requests",
    );
    const local = securityHeaders({ development: false, https: false });
    expect(keys(local)).not.toContain("Strict-Transport-Security");
  });

  it("blocks framing, plugins and foreign form posts", () => {
    const csp = contentSecurityPolicy({ development: false, https: true });
    expect(csp).toContain("frame-ancestors 'none'");
    expect(csp).toContain("object-src 'none'");
    expect(csp).toContain("base-uri 'self'");
    expect(csp).toMatch(
      /form-action 'self' https:\/\/www\.paypal\.com https:\/\/www\.sandbox\.paypal\.com(;|$)/,
    );
  });

  it("allows eval only in development", () => {
    expect(contentSecurityPolicy({ development: true, https: false })).toContain("'unsafe-eval'");
    expect(contentSecurityPolicy({ development: false, https: true })).not.toContain(
      "'unsafe-eval'",
    );
  });
});
