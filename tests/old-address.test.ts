import { describe, expect, it } from "vitest";
import { OLD_HOST, oldAddressRedirects } from "@/config/old-address";

describe("redirect from the old address", () => {
  it("stays off until the site has moved", () => {
    expect(oldAddressRedirects(undefined)).toEqual([]);
    expect(oldAddressRedirects("http://localhost:3000")).toEqual([]);
    expect(oldAddressRedirects(`https://${OLD_HOST}`)).toEqual([]);
  });

  it("sends the old address, and only that one, to the new address", () => {
    expect(oldAddressRedirects("https://www.passengerparcel.com/")).toMatchObject([
      {
        has: [{ type: "host", value: OLD_HOST }],
        destination: "https://www.passengerparcel.com/:path",
        permanent: true,
      },
    ]);
  });
});
