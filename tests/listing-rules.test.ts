import { describe, expect, it } from "vitest";
import {
  canTransition,
  computeExpiresAt,
  earliestAllowedDate,
  fromMinorUnits,
  isIsoDate,
  makeSlug,
  toMinorUnits,
} from "@/lib/listing-rules";
import { listingSchema, normalisePhone } from "@/lib/validation/listing";
import { trimDecimals } from "@/server/listings/service";
import { createCipher, deriveDevKey } from "@/server/listings/crypto";

const NOW = new Date("2027-01-10T09:00:00Z");

export function validInput(overrides: Record<string, unknown> = {}) {
  return {
    originCountry: "GB",
    originCityId: 1,
    destinationCountry: "NG",
    destinationCityId: 2,
    departureDate: "2027-02-01",
    departureTime: "",
    arrivalDate: "",
    enquiryDeadline: "2027-01-28",
    capacityKg: "10",
    pricePerKg: "15",
    currencyCode: "USD",
    airlineName: "",
    description: "",
    routeNotes: "",
    contacts: {
      email: { enabled: true, value: "pat@example.com", consent: true },
      messaging: { enabled: false, value: "", consent: false },
    },
    acceptTerms: true,
    ...overrides,
  };
}

const errorsFor = (input: unknown) => {
  const r = listingSchema(NOW).safeParse(input);
  return r.success
    ? {}
    : Object.fromEntries(r.error.issues.map((i) => [i.path.join("."), i.message]));
};

describe("listing validation", () => {
  it("needs the last day for enquiries on or before departure", () => {
    // Departs 1 Feb: enquiries can't close on 3 Feb, after the flight has left.
    expect(errorsFor(validInput({ enquiryDeadline: "2027-02-03" }))).toHaveProperty(
      "enquiryDeadline",
    );
    expect(errorsFor(validInput({ enquiryDeadline: "2027-02-02" }))).toHaveProperty(
      "enquiryDeadline",
    );
    // The same day as departure, or earlier, is fine.
    expect(errorsFor(validInput({ enquiryDeadline: "2027-02-01" }))).toEqual({});
    expect(errorsFor(validInput({ enquiryDeadline: "2027-01-20" }))).toEqual({});
  });

  it("needs arrival on or after departure", () => {
    expect(errorsFor(validInput({ arrivalDate: "2027-01-31" }))).toHaveProperty("arrivalDate");
    expect(errorsFor(validInput({ arrivalDate: "2027-02-02" }))).toEqual({});
  });

  it("accepts a valid listing", () => {
    expect(errorsFor(validInput())).toEqual({});
  });

  it("rejects identical origin and destination city", () => {
    expect(errorsFor(validInput({ destinationCityId: 1 }))).toHaveProperty("destinationCityId");
  });

  it("rejects zero or negative capacity and price", () => {
    expect(errorsFor(validInput({ capacityKg: "0" }))).toHaveProperty("capacityKg");
    expect(errorsFor(validInput({ capacityKg: "-3" }))).toHaveProperty("capacityKg");
    expect(errorsFor(validInput({ pricePerKg: "0" }))).toHaveProperty("pricePerKg");
    expect(errorsFor(validInput({ pricePerKg: "-1" }))).toHaveProperty("pricePerKg");
    expect(errorsFor(validInput({ pricePerKg: "abc" }))).toHaveProperty("pricePerKg");
  });

  it("rejects capacity above the limit or with too many decimals", () => {
    expect(errorsFor(validInput({ capacityKg: "101" }))).toHaveProperty("capacityKg");
    expect(errorsFor(validInput({ capacityKg: "2.25" }))).toHaveProperty("capacityKg");
  });

  it("rejects past departure dates and impossible dates", () => {
    expect(errorsFor(validInput({ departureDate: "2027-01-01" }))).toHaveProperty("departureDate");
    expect(errorsFor(validInput({ departureDate: "2027-02-30" }))).toHaveProperty("departureDate");
  });

  it("allows a same-day departure for travellers behind UTC", () => {
    // 09:00 UTC on 10 Jan is 21:00 on 9 Jan at UTC-12, so 9 Jan is still allowed.
    expect(earliestAllowedDate(NOW)).toBe("2027-01-09");
  });

  it("requires the enquiry deadline to be on or before departure", () => {
    expect(errorsFor(validInput({ enquiryDeadline: "2027-02-02" }))).toHaveProperty(
      "enquiryDeadline",
    );
    expect(errorsFor(validInput({ enquiryDeadline: "2027-02-01" }))).toEqual({});
  });

  it("rejects arrival before departure", () => {
    expect(errorsFor(validInput({ arrivalDate: "2027-01-31" }))).toHaveProperty("arrivalDate");
  });

  it("requires at least one contact method", () => {
    const contacts = {
      email: { enabled: false, value: "", consent: false },
      messaging: { enabled: false, value: "", consent: false },
    };
    expect(errorsFor(validInput({ contacts }))).toHaveProperty("contacts");
  });

  it("requires explicit consent for each selected contact method", () => {
    const input = validInput();
    input.contacts.email.consent = false;
    expect(errorsFor(input)).toHaveProperty("contacts.email.consent");
  });

  it("validates emails", () => {
    const input = validInput();
    input.contacts.email.value = "not-an-email";
    expect(errorsFor(input)).toHaveProperty(["contacts.email.value"]);
  });

  it("never requires a phone number, and hides one unless told to show it", () => {
    const data = (o: Record<string, unknown>) => listingSchema(NOW).parse(validInput(o));
    expect(data({})).toMatchObject({ phone: "", showPhone: false });
    expect(data({ phone: "+44 7911 123456" })).toMatchObject({ showPhone: false });
    // Switching display on without a number isn't an error.
    expect(errorsFor(validInput({ phone: " ", showPhone: true }))).toEqual({});
    expect(errorsFor(validInput({ phone: "12345" }))).toHaveProperty("phone");
  });

  it("counts a phone number as a way to be contacted only when it's displayed", () => {
    const contacts = {
      email: { enabled: false, value: "", consent: false },
      messaging: { enabled: false, value: "", consent: false },
    };
    const phone = "+44 7911 123456";
    expect(errorsFor(validInput({ contacts, phone, showPhone: true }))).toEqual({});
    expect(errorsFor(validInput({ contacts, phone })).contacts).toMatch(/hidden phone number/);
  });

  it("allows website messaging with consent and no contact detail", () => {
    const input = validInput();
    input.contacts.messaging = { enabled: true, value: "", consent: true };
    expect(errorsFor(input)).toEqual({});
    input.contacts.messaging.consent = false;
    expect(errorsFor(input)).toHaveProperty(["contacts.messaging.consent"]);
  });

  it("requires confirming the listing rules", () => {
    expect(errorsFor(validInput({ acceptTerms: false }))).toHaveProperty("acceptTerms");
  });

  it("normalises phone numbers to E.164", () => {
    expect(normalisePhone("+44 7911 123456")).toBe("+447911123456");
    expect(normalisePhone("07911 123456")).toBeNull(); // no country code
  });
});

describe("money", () => {
  it("converts decimal strings to minor units exactly", () => {
    expect(toMinorUnits("12.5", 2)).toBe(1250);
    expect(toMinorUnits("0.1", 2)).toBe(10);
    expect(toMinorUnits("1500", 0)).toBe(1500);
    expect(toMinorUnits("1.234", 3)).toBe(1234);
    expect(toMinorUnits("1.5", 0)).toBeNull();
    expect(toMinorUnits("1.234", 2)).toBeNull();
  });

  it("formats back without losing digits", () => {
    expect(fromMinorUnits(1250, 2)).toBe("12.50");
    expect(trimDecimals(fromMinorUnits(1250, 2))).toBe("12.5");
    expect(trimDecimals(fromMinorUnits(1200, 2))).toBe("12");
    expect(trimDecimals(fromMinorUnits(1200, 0))).toBe("1200");
  });
});

describe("dates and slugs", () => {
  it("validates ISO dates", () => {
    expect(isIsoDate("2027-02-28")).toBe(true);
    expect(isIsoDate("2027-02-29")).toBe(false);
    expect(isIsoDate("28/02/2027")).toBe(false);
  });

  it("expires listings after the departure date has ended everywhere", () => {
    expect(computeExpiresAt("2027-02-01").toISOString()).toBe("2027-02-02T12:00:00.000Z");
  });

  it("makes readable, URL-safe slugs", () => {
    expect(makeSlug("São Paulo", "Lagos", "2027-02-01", "ab12")).toBe(
      "sao-paulo-to-lagos-2027-02-01-ab12",
    );
  });
});

describe("status machine", () => {
  it("lets publishers pause and resume live listings", () => {
    expect(canTransition("published", "paused", "publisher")).toBe(true);
    expect(canTransition("paused", "published", "publisher")).toBe(true);
  });

  it("doesn't let publishers publish without payment", () => {
    expect(canTransition("pending_payment", "published", "publisher")).toBe(false);
    expect(canTransition("draft", "published", "publisher")).toBe(false);
  });

  it("doesn't let publishers restore a listing removed by an admin", () => {
    expect(canTransition("removed_by_admin", "published", "publisher")).toBe(false);
    expect(canTransition("removed_by_admin", "removed_by_publisher", "publisher")).toBe(false);
  });

  it("only the system publishes after payment", () => {
    expect(canTransition("pending_payment", "published", "system")).toBe(true);
    expect(canTransition("pending_payment", "payment_failed", "system")).toBe(true);
  });
});

describe("contact encryption", () => {
  const cipher = createCipher(deriveDevKey("test-secret"));

  it("round-trips and never stores plaintext", () => {
    const enc = cipher.encrypt("+447911123456");
    expect(enc).not.toContain("7700900123");
    expect(cipher.decrypt(enc)).toBe("+447911123456");
  });

  it("uses a fresh IV each time", () => {
    expect(cipher.encrypt("a@b.com")).not.toBe(cipher.encrypt("a@b.com"));
  });

  it("detects tampering", () => {
    const enc = cipher.encrypt("a@b.com");
    const parts = enc.split(":");
    parts[3] = Buffer.from("tampered").toString("base64");
    expect(() => cipher.decrypt(parts.join(":"))).toThrow();
  });
});
