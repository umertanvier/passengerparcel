import { describe, expect, it } from "vitest";
import { clientIp, visitorHash } from "@/server/privacy";

describe("visitor address", () => {
  it("ignores an address the visitor made up", () => {
    const real = { "x-vercel-forwarded-for": "203.0.113.7", "user-agent": "Browser" };
    const faked = new Headers({ ...real, "cf-connecting-ip": "1.2.3.4", "x-real-ip": "5.6.7.8" });
    expect(clientIp(faked)).toBe("203.0.113.7");
    expect(visitorHash("secret", faked)).toBe(visitorHash("secret", new Headers(real)));
    expect(clientIp(new Headers({ "cf-connecting-ip": "1.2.3.4" }))).toBeUndefined();
  });

  it("uses the first forwarded address, and tells visitors apart", () => {
    expect(clientIp(new Headers({ "x-forwarded-for": "198.51.100.1, 10.0.0.1" }))).toBe(
      "198.51.100.1",
    );
    const of = (ip: string) => visitorHash("secret", new Headers({ "x-forwarded-for": ip }));
    expect(of("198.51.100.1")).not.toBe(of("198.51.100.2"));
  });
});
