import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { createDb, type DbConnection } from "@/db/create-db";
import {
  auditLog,
  city,
  conversation,
  country,
  currency,
  listing,
  listingContact,
  message,
  phoneOtp,
  report,
  user,
  userBlock,
  verifiedPhone,
} from "@/db/schema";
import { createCipher, deriveDevKey } from "@/server/listings/crypto";
import { createListing, type ListingDeps } from "@/server/listings/service";
import {
  confirmPhoneVerification,
  isPhoneVerified,
  listVerifiedPhones,
  PHONE_LIMITS,
  PHONE_VERIFICATION_UNAVAILABLE,
  removeVerifiedPhone,
  startPhoneVerification,
  type PhoneDeps,
} from "@/server/phone/service";
import {
  developmentVerifier,
  devTexts,
  disabledVerifier,
  twilioVerifier,
  type SmsVerifier,
} from "@/server/phone/sms";
import {
  blockInConversation,
  claimNewMessageEmail,
  countUnread,
  getConversation,
  getConversationForStaff,
  listConversations,
  MESSAGE_LIMITS,
  reportConversation,
  sendMessage,
  setMessageHidden,
  startConversation,
  unblockUser,
} from "@/server/messaging/service";

const NOW = new Date("2027-01-10T09:00:00Z");
const later = (seconds: number) => new Date(NOW.getTime() + seconds * 1000);
const cipher = createCipher(deriveDevKey("test"));
const hashKey = Buffer.alloc(32, 7);
let conn: DbConnection;

/** A stand-in SMS provider: the right code is always 123456. */
function fakeSms(): SmsVerifier & { sent: string[] } {
  const sent: string[] = [];
  return {
    kind: "development",
    sent,
    async start(phone) {
      sent.push(phone);
      return { ok: true };
    },
    async check(_phone, code) {
      return code === "123456" ? "approved" : "wrong";
    },
  };
}

async function addUser(id: string, extra: Partial<typeof user.$inferInsert> = {}) {
  await conn.db
    .insert(user)
    .values({ id, name: `${id} Smith`, email: `${id}@example.com`, emailVerified: true, ...extra });
}

function listingInput(contacts: Record<string, unknown>) {
  return {
    originCountry: "GB",
    originCityId: 1,
    destinationCountry: "NG",
    destinationCityId: 2,
    departureDate: "2027-02-01",
    enquiryDeadline: "2027-01-28",
    capacityKg: "10",
    pricePerKg: "15",
    currencyCode: "USD",
    contacts: {
      whatsapp: { enabled: false, value: "", consent: false },
      email: { enabled: false, value: "", consent: false },
      phone: { enabled: false, value: "", consent: false },
      messaging: { enabled: false, value: "", consent: false },
      ...contacts,
    },
    acceptTerms: true,
  };
}

beforeAll(async () => {
  conn = createDb({ pgliteDataDir: "memory://" });
  await conn.migrate();
  await conn.db.insert(country).values([
    { code: "GB", name: "United Kingdom", listingsEnabled: true },
    { code: "NG", name: "Nigeria", listingsEnabled: true },
  ]);
  await conn.db.insert(city).values([
    { id: 1, countryCode: "GB", name: "London", asciiName: "London", population: 9_000_000 },
    { id: 2, countryCode: "NG", name: "Lagos", asciiName: "Lagos", population: 15_000_000 },
  ]);
  await conn.db.insert(currency).values([{ code: "USD", name: "US Dollar", minorUnits: 2 }]);
  for (const id of ["alice", "bob", "carol", "mod"]) await addUser(id);
  await conn.db.update(user).set({ role: "moderator" }).where(eq(user.id, "mod"));
});

afterAll(async () => {
  await conn.close();
});

// ---------------------------------------------------------------------------
// Phone verification
// ---------------------------------------------------------------------------

describe("phone verification", () => {
  let deps: PhoneDeps & { sms: ReturnType<typeof fakeSms> };
  beforeEach(async () => {
    await conn.db.delete(phoneOtp);
    await conn.db.delete(verifiedPhone);
    deps = { db: conn.db, cipher, hashKey, sms: fakeSms() };
  });

  it("texts a code and verifies the number with the right code", async () => {
    const sent = await startPhoneVerification(deps, "alice", "+44 7911 123456", NOW);
    expect(sent).toEqual({ ok: true, phone: "+447911123456" });
    expect(deps.sms.sent).toEqual(["+447911123456"]);

    const wrong = await confirmPhoneVerification(
      deps,
      "alice",
      "+447911123456",
      "000000",
      later(5),
    );
    expect(wrong.ok).toBe(false);
    const right = await confirmPhoneVerification(
      deps,
      "alice",
      "07911 123456".replace(/^0/, "+44"),
      "123 456",
      later(10),
    );
    expect(right).toEqual({ ok: true, phone: "+447911123456" });

    expect(await isPhoneVerified(deps, "alice", "+44 7911 123456")).toBe(true);
    expect(await isPhoneVerified(deps, "bob", "+44 7911 123456")).toBe(false);
    const [row] = await conn.db.select().from(verifiedPhone);
    expect(row.phoneEncrypted).not.toContain("7911"); // encrypted at rest
    expect(row.phoneHash).not.toContain("7911");
    const list = await listVerifiedPhones(deps, "alice");
    expect(list.map((p) => p.display)).toEqual(["+44 7911 123456"]);
  });

  it("says so when the number is already verified, without texting", async () => {
    await startPhoneVerification(deps, "alice", "+447911123456", NOW);
    await confirmPhoneVerification(deps, "alice", "+447911123456", "123456", later(5));
    const again = await startPhoneVerification(deps, "alice", "+447911123456", later(60));
    expect(again).toMatchObject({ ok: true, alreadyVerified: true });
    expect(deps.sms.sent).toHaveLength(1);
  });

  it("rejects invalid numbers before contacting the provider", async () => {
    const res = await startPhoneVerification(deps, "alice", "12345", NOW);
    expect(res.ok).toBe(false);
    expect(deps.sms.sent).toHaveLength(0);
  });

  it("limits how often codes can be sent", async () => {
    expect((await startPhoneVerification(deps, "alice", "+447911123456", NOW)).ok).toBe(true);
    const tooSoon = await startPhoneVerification(deps, "alice", "+447911123456", later(10));
    expect(tooSoon).toMatchObject({ ok: false, error: expect.stringMatching(/30 seconds/) });
    for (let i = 1; i < PHONE_LIMITS.perUserPerHour; i++) {
      expect((await startPhoneVerification(deps, "alice", "+447911123456", later(i * 40))).ok).toBe(
        true,
      );
    }
    const hourly = await startPhoneVerification(deps, "alice", "+447911123456", later(400));
    expect(hourly).toMatchObject({ ok: false, error: expect.stringMatching(/a lot of codes/) });
  });

  it("limits codes to one number across accounts", async () => {
    for (let i = 0; i < PHONE_LIMITS.perNumberPerDay; i++) {
      const who = ["alice", "bob", "carol"][i % 3];
      expect((await startPhoneVerification(deps, who, "+447911123456", later(i * 31))).ok).toBe(
        true,
      );
    }
    const res = await startPhoneVerification(deps, "carol", "+447911123456", later(3600));
    expect(res.ok).toBe(false);
  });

  it("stops accepting codes after too many wrong tries, and when expired", async () => {
    await startPhoneVerification(deps, "alice", "+447911123456", NOW);
    for (let i = 0; i < PHONE_LIMITS.maxAttempts; i++) {
      await confirmPhoneVerification(deps, "alice", "+447911123456", "999999", later(i + 1));
    }
    const locked = await confirmPhoneVerification(
      deps,
      "alice",
      "+447911123456",
      "123456",
      later(20),
    );
    expect(locked).toMatchObject({ ok: false, error: expect.stringMatching(/Too many/) });

    await startPhoneVerification(deps, "bob", "+447911123457", NOW);
    const expired = await confirmPhoneVerification(
      deps,
      "bob",
      "+447911123457",
      "123456",
      later(PHONE_LIMITS.codeTtlMinutes * 60 + 1),
    );
    expect(expired).toMatchObject({ ok: false, error: expect.stringMatching(/expired/) });
  });

  it("removes a verified number for its owner only", async () => {
    await startPhoneVerification(deps, "alice", "+447911123456", NOW);
    await confirmPhoneVerification(deps, "alice", "+447911123456", "123456", later(5));
    const [p] = await listVerifiedPhones(deps, "alice");
    expect(await removeVerifiedPhone(deps, "bob", p.id)).toBe(false);
    expect(await removeVerifiedPhone(deps, "alice", p.id)).toBe(true);
    expect(await isPhoneVerified(deps, "alice", "+447911123456")).toBe(false);
  });
});

describe("phone verification switched off (production without Twilio)", () => {
  beforeEach(async () => {
    await conn.db.delete(phoneOtp);
    await conn.db.delete(verifiedPhone);
  });

  it("refuses to send or check codes, and records nothing", async () => {
    const deps: PhoneDeps = { db: conn.db, cipher, hashKey, sms: disabledVerifier() };
    const sent = await startPhoneVerification(deps, "alice", "+447911123456", NOW);
    expect(sent).toEqual({ ok: false, error: PHONE_VERIFICATION_UNAVAILABLE });
    const confirmed = await confirmPhoneVerification(
      deps,
      "alice",
      "+447911123456",
      "123456",
      later(5),
    );
    expect(confirmed).toEqual({ ok: false, error: PHONE_VERIFICATION_UNAVAILABLE });
    expect(await conn.db.select().from(phoneOtp)).toHaveLength(0);
    expect(await isPhoneVerified(deps, "alice", "+447911123456")).toBe(false);
  });

  it("keeps numbers verified earlier: listed, recognised and removable", async () => {
    const on: PhoneDeps = { db: conn.db, cipher, hashKey, sms: fakeSms() };
    await startPhoneVerification(on, "alice", "+447911123456", NOW);
    await confirmPhoneVerification(on, "alice", "+447911123456", "123456", later(5));

    const off: PhoneDeps = { ...on, sms: disabledVerifier() };
    expect(await startPhoneVerification(off, "alice", "+44 7911 123456", later(60))).toEqual({
      ok: true,
      phone: "+447911123456",
      alreadyVerified: true,
    });
    const [p] = await listVerifiedPhones(off, "alice");
    expect(p.display).toBe("+44 7911 123456");
    expect(await removeVerifiedPhone(off, "alice", p.id)).toBe(true);
  });

  it("the disabled verifier never approves a code", async () => {
    const v = disabledVerifier();
    expect(await v.start("+447911123456")).toEqual({ ok: false, reason: "failed" });
    expect(await v.check("+447911123456", "123456")).toBe("expired");
  });
});

describe("SMS providers", () => {
  it("calls Twilio Verify with the right requests and maps its answers", async () => {
    const calls: { url: string; body: string; auth: string }[] = [];
    const answers = [
      new Response(JSON.stringify({ status: "pending" }), { status: 201 }),
      new Response(JSON.stringify({ status: "approved" }), { status: 200 }),
      new Response(JSON.stringify({ status: "pending" }), { status: 200 }),
      new Response("{}", { status: 404 }),
      new Response(JSON.stringify({ code: 60200 }), { status: 400 }),
    ];
    const fetchImpl = (async (url: string, init: RequestInit) => {
      calls.push({
        url,
        body: String(init.body),
        auth: String((init.headers as Record<string, string>).Authorization),
      });
      return answers.shift()!;
    }) as unknown as typeof fetch;
    const t = twilioVerifier({ accountSid: "AC1", authToken: "tok", serviceSid: "VA1", fetchImpl });

    expect(await t.start("+447911123456")).toEqual({ ok: true });
    expect(calls[0].url).toBe("https://verify.twilio.com/v2/Services/VA1/Verifications");
    expect(calls[0].body).toBe("To=%2B447911123456&Channel=sms");
    expect(calls[0].auth).toBe(`Basic ${Buffer.from("AC1:tok").toString("base64")}`);
    expect(await t.check("+447911123456", "123456")).toBe("approved");
    expect(calls[1].url).toMatch(/\/VerificationCheck$/);
    expect(await t.check("+447911123456", "000000")).toBe("wrong");
    expect(await t.check("+447911123456", "123456")).toBe("expired");
    expect(await t.start("+15005550001")).toEqual({ ok: false, reason: "invalid_number" });
  });

  it("shows development codes in the dev inbox and checks them", async () => {
    const dev = developmentVerifier();
    await dev.start("+447911000111");
    const text = devTexts()[0];
    expect(text.to).toBe("+447911000111");
    const code = text.body.match(/\d{6}/)![0];
    expect(await dev.check("+447911000111", code === "000000" ? "000001" : "000000")).toBe("wrong");
    expect(await dev.check("+447911000111", code)).toBe("approved");
    expect(await dev.check("+447911000111", code)).toBe("expired"); // single use
  });
});

describe("listings need verified phone numbers", () => {
  let deps: ListingDeps;
  beforeEach(async () => {
    await conn.db.delete(listing);
    await conn.db.delete(verifiedPhone);
    await conn.db.delete(phoneOtp);
    deps = { db: conn.db, cipher, phoneHashKey: hashKey };
  });

  it("refuses an unverified WhatsApp number, then accepts it once verified", async () => {
    const input = listingInput({
      whatsapp: { enabled: true, value: "+44 7911 123456", consent: true },
      email: { enabled: true, value: "a@example.com", consent: true },
    });
    const refused = await createListing(deps, "alice", input, NOW);
    expect(refused.ok).toBe(false);
    if (!refused.ok) expect(refused.fieldErrors).toHaveProperty(["contacts.whatsapp.value"]);

    const phone = { db: conn.db, cipher, hashKey, sms: fakeSms() };
    await startPhoneVerification(phone, "alice", "+447911123456", NOW);
    await confirmPhoneVerification(phone, "alice", "+447911123456", "123456", later(5));

    const ok = await createListing(deps, "alice", input, later(10));
    expect(ok).toEqual({ ok: true, data: expect.anything() });
    const contacts = await conn.db.select().from(listingContact);
    expect(contacts.find((c) => c.method === "whatsapp")?.verifiedAt).toBeInstanceOf(Date);
    expect(contacts.find((c) => c.method === "email")?.verifiedAt).toBeNull();
  });

  it("doesn't accept someone else's verified number", async () => {
    const phone = { db: conn.db, cipher, hashKey, sms: fakeSms() };
    await startPhoneVerification(phone, "bob", "+447911123456", NOW);
    await confirmPhoneVerification(phone, "bob", "+447911123456", "123456", later(5));
    const res = await createListing(
      deps,
      "alice",
      listingInput({ phone: { enabled: true, value: "+447911123456", consent: true } }),
      later(10),
    );
    expect(res.ok).toBe(false);
  });

  it("allows website messaging on its own, with no stored contact detail", async () => {
    const res = await createListing(
      deps,
      "alice",
      listingInput({ messaging: { enabled: true, value: "", consent: true } }),
      NOW,
    );
    expect(res.ok).toBe(true);
    const [c] = await conn.db.select().from(listingContact);
    expect(c.method).toBe("messaging");
    expect(c.valueEncrypted).toBeNull();
  });
});

// ---------------------------------------------------------------------------
// Website messaging
// ---------------------------------------------------------------------------

describe("website messaging", () => {
  let live: string;
  let noMessaging: string;
  const staff = { id: "mod", email: "mod@example.com", role: "moderator" };

  async function makeListing(owner: string, withMessaging: boolean) {
    const res = await createListing(
      { db: conn.db, cipher },
      owner,
      listingInput(
        withMessaging
          ? { messaging: { enabled: true, value: "", consent: true } }
          : { email: { enabled: true, value: "x@example.com", consent: true } },
      ),
      NOW,
    );
    if (!res.ok) throw new Error("listing not created");
    await conn.db
      .update(listing)
      .set({ status: "published", publishedAt: NOW })
      .where(eq(listing.id, res.data.id));
    return res.data.id;
  }

  beforeEach(async () => {
    await conn.db.delete(report);
    await conn.db.delete(conversation);
    await conn.db.delete(userBlock);
    await conn.db.delete(listing);
    await conn.db.delete(auditLog);
    live = await makeListing("alice", true);
    noMessaging = await makeListing("alice", false);
  });

  it("starts a conversation, and continues it on a second enquiry", async () => {
    const first = await startConversation(
      conn.db,
      { userId: "bob", listingId: live, body: "Hi!" },
      NOW,
    );
    expect(first).toMatchObject({ ok: true, recipientId: "alice" });
    const second = await startConversation(
      conn.db,
      { userId: "bob", listingId: live, body: "Still there?" },
      later(60),
    );
    expect(second.ok && first.ok && second.conversationId === first.conversationId).toBe(true);
    expect(await conn.db.select().from(conversation)).toHaveLength(1);
    expect(await conn.db.select().from(message)).toHaveLength(2);
    const [c] = await conn.db.select().from(conversation);
    expect(c.listingLabel).toBe("London → Lagos, 1 Feb 2027");
  });

  it("stores a message once when Send is pressed twice at the same moment", async () => {
    const enquiry = { userId: "bob", listingId: live, body: "Hi!" };
    const results = await Promise.all([
      startConversation(conn.db, enquiry, NOW),
      startConversation(conn.db, enquiry, NOW),
    ]);
    expect(results.every((r) => r.ok)).toBe(true);
    expect(await conn.db.select().from(conversation)).toHaveLength(1);
    expect(await conn.db.select().from(message)).toHaveLength(1);
    // The same words sent again later are a new message.
    expect(await startConversation(conn.db, enquiry, later(60))).toMatchObject({ ok: true });
    expect(await conn.db.select().from(message)).toHaveLength(2);
  });

  it("refuses messages that can't or shouldn't be sent", async () => {
    const own = await startConversation(
      conn.db,
      { userId: "alice", listingId: live, body: "Hi" },
      NOW,
    );
    expect(own).toMatchObject({ ok: false, error: expect.stringMatching(/your own/) });
    const none = await startConversation(
      conn.db,
      { userId: "bob", listingId: noMessaging, body: "Hi" },
      NOW,
    );
    expect(none).toMatchObject({
      ok: false,
      error: expect.stringMatching(/doesn’t take messages/),
    });
    const empty = await startConversation(
      conn.db,
      { userId: "bob", listingId: live, body: "   " },
      NOW,
    );
    expect(empty.ok).toBe(false);
    const long = await startConversation(
      conn.db,
      { userId: "bob", listingId: live, body: "x".repeat(MESSAGE_LIMITS.maxLength + 1) },
      NOW,
    );
    expect(long.ok).toBe(false);

    await conn.db.update(listing).set({ isDemo: true }).where(eq(listing.id, live));
    const sample = await startConversation(
      conn.db,
      { userId: "bob", listingId: live, body: "Hi" },
      NOW,
    );
    expect(sample).toMatchObject({ ok: false, error: expect.stringMatching(/sample/) });
    await conn.db
      .update(listing)
      .set({ isDemo: false, status: "paused" })
      .where(eq(listing.id, live));
    const paused = await startConversation(
      conn.db,
      { userId: "bob", listingId: live, body: "Hi" },
      NOW,
    );
    expect(paused.ok).toBe(false);
    await conn.db.update(listing).set({ status: "published" }).where(eq(listing.id, live));
    await conn.db.update(user).set({ banned: true }).where(eq(user.id, "alice"));
    const suspended = await startConversation(
      conn.db,
      { userId: "bob", listingId: live, body: "Hi" },
      NOW,
    );
    expect(suspended.ok).toBe(false);
    await conn.db.update(user).set({ banned: false }).where(eq(user.id, "alice"));
  });

  it("limits messages before the traveller replies", async () => {
    const start = await startConversation(
      conn.db,
      { userId: "bob", listingId: live, body: "1" },
      NOW,
    );
    if (!start.ok) throw new Error();
    const id = start.conversationId;
    for (let i = 2; i <= MESSAGE_LIMITS.beforeFirstReply; i++) {
      expect(
        (
          await sendMessage(
            conn.db,
            { userId: "bob", conversationId: id, body: String(i) },
            later(i),
          )
        ).ok,
      ).toBe(true);
    }
    const blocked = await sendMessage(
      conn.db,
      { userId: "bob", conversationId: id, body: "more" },
      later(10),
    );
    expect(blocked).toMatchObject({ ok: false, error: expect.stringMatching(/wait for a reply/) });
    expect(
      (
        await sendMessage(
          conn.db,
          { userId: "alice", conversationId: id, body: "Hello" },
          later(11),
        )
      ).ok,
    ).toBe(true);
    expect(
      (await sendMessage(conn.db, { userId: "bob", conversationId: id, body: "Great" }, later(12)))
        .ok,
    ).toBe(true);
    // Outsiders can't post into it.
    const outsider = await sendMessage(
      conn.db,
      { userId: "carol", conversationId: id, body: "hi" },
      later(13),
    );
    expect(outsider).toMatchObject({ ok: false, error: "Conversation not found." });
  });

  it("tracks unread conversations and marks them read when opened", async () => {
    const start = await startConversation(
      conn.db,
      { userId: "bob", listingId: live, body: "Hello" },
      NOW,
    );
    if (!start.ok) throw new Error();
    expect(await countUnread(conn.db, "alice")).toBe(1);
    expect(await countUnread(conn.db, "bob")).toBe(0);
    const [inbox] = await listConversations(conn.db, "alice");
    expect(inbox).toMatchObject({
      unread: true,
      otherName: "bob S.",
      preview: "Hello",
      role: "about_your_listing",
    });

    const view = await getConversation(conn.db, "alice", start.conversationId, later(5));
    expect(view?.messages.map((m) => [m.mine, m.body])).toEqual([[false, "Hello"]]);
    expect(await countUnread(conn.db, "alice")).toBe(0);
    expect(await getConversation(conn.db, "carol", start.conversationId)).toBeNull();
  });

  it("emails a recipient once per unread streak", async () => {
    const start = await startConversation(
      conn.db,
      { userId: "bob", listingId: live, body: "1" },
      NOW,
    );
    if (!start.ok) throw new Error();
    const id = start.conversationId;
    expect(await claimNewMessageEmail(conn.db, id, "alice", NOW)).toMatchObject({
      email: "alice@example.com",
    });
    await sendMessage(conn.db, { userId: "bob", conversationId: id, body: "2" }, later(1));
    expect(await claimNewMessageEmail(conn.db, id, "alice", later(1))).toBeNull();
    await getConversation(conn.db, "alice", id, later(2)); // she reads it
    await sendMessage(conn.db, { userId: "bob", conversationId: id, body: "3" }, later(3));
    expect(await claimNewMessageEmail(conn.db, id, "alice", later(3))).not.toBeNull();
    expect(await claimNewMessageEmail(conn.db, id, "carol", later(3))).toBeNull();
  });

  it("blocking stops messages both ways until unblocked", async () => {
    const start = await startConversation(
      conn.db,
      { userId: "bob", listingId: live, body: "Hi" },
      NOW,
    );
    if (!start.ok) throw new Error();
    const id = start.conversationId;
    expect((await blockInConversation(conn.db, "alice", id)).ok).toBe(true);
    expect(
      (await sendMessage(conn.db, { userId: "bob", conversationId: id, body: "?" }, later(1))).ok,
    ).toBe(false);
    expect(
      (await sendMessage(conn.db, { userId: "alice", conversationId: id, body: "?" }, later(1))).ok,
    ).toBe(false);
    const other = await makeListing("alice", true);
    expect(
      (await startConversation(conn.db, { userId: "bob", listingId: other, body: "Hi" }, later(2)))
        .ok,
    ).toBe(false);
    const view = await getConversation(conn.db, "alice", id);
    expect(view).toMatchObject({ blockedByMe: true, cannotReply: expect.any(String) });

    await unblockUser(conn.db, "alice", "bob");
    expect(
      (await sendMessage(conn.db, { userId: "alice", conversationId: id, body: "ok" }, later(3)))
        .ok,
    ).toBe(true);
  });

  it("reports a conversation, lets staff read only reported ones, and audits it", async () => {
    const start = await startConversation(
      conn.db,
      { userId: "bob", listingId: live, body: "Pay me first" },
      NOW,
    );
    if (!start.ok) throw new Error();
    const id = start.conversationId;
    expect(await getConversationForStaff(conn.db, staff, id)).toBeNull(); // not reported yet

    const bad = await reportConversation(conn.db, {
      userId: "alice",
      conversationId: id,
      reason: "nonsense",
      reporterHash: "h",
    });
    expect(bad.ok).toBe(false);
    const res = await reportConversation(
      conn.db,
      {
        userId: "alice",
        conversationId: id,
        reason: "scam_or_fraud",
        reporterHash: "h",
        alsoBlock: true,
      },
      later(1),
    );
    expect(res.ok).toBe(true);
    const [r] = await conn.db.select().from(report);
    expect(r).toMatchObject({
      conversationId: id,
      targetUserId: "bob",
      targetType: "user",
      reporterId: "alice",
    });
    expect(await conn.db.select().from(userBlock)).toEqual([
      expect.objectContaining({ blockerId: "alice", blockedId: "bob" }),
    ]);

    const asUser = await getConversationForStaff(conn.db, { ...staff, role: "user" }, id);
    expect(asUser).toBeNull();
    const asMod = await getConversationForStaff(conn.db, staff, id, later(2));
    expect(asMod?.messages.map((m) => m.body)).toEqual(["Pay me first"]);
    const audits = await conn.db.select().from(auditLog);
    expect(audits.map((a) => a.action)).toEqual(["conversation.view"]);

    const msgId = asMod!.messages[0].id;
    expect((await setMessageHidden(conn.db, staff, msgId, true, "x")).ok).toBe(false); // needs a reason
    expect(
      (await setMessageHidden(conn.db, staff, msgId, true, "Asked for payment up front")).ok,
    ).toBe(true);
    const bobView = await getConversation(conn.db, "bob", id);
    expect(bobView?.messages[0].body).toBeNull();
    const [{ hiddenAt }] = await conn.db.select().from(message);
    expect(hiddenAt).toBeInstanceOf(Date);
    expect((await conn.db.select().from(auditLog)).map((a) => a.action)).toContain("message.hide");
  });

  it("keeps the conversation for the other person when an account is deleted", async () => {
    await addUser("dave");
    const start = await startConversation(
      conn.db,
      { userId: "dave", listingId: live, body: "Hi" },
      NOW,
    );
    if (!start.ok) throw new Error();
    await conn.db.delete(user).where(eq(user.id, "dave"));
    const view = await getConversation(conn.db, "alice", start.conversationId);
    expect(view).toMatchObject({
      otherName: "Deleted account",
      cannotReply: expect.stringMatching(/deleted/),
    });
    expect(view?.messages).toHaveLength(1);
  });
});
