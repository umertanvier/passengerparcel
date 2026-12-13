import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { createDb, type DbConnection } from "@/db/create-db";
import { auditLog, supportAttachment, supportMessage, supportTicket, user } from "@/db/schema";
import { safeFileName, sniffAttachmentType, SUPPORT_LIMITS } from "@/lib/support";
import type { Staff } from "@/server/moderation/service";
import {
  addNote,
  checkFiles,
  countTicketsByStatus,
  countUnreadReplies,
  createTicket,
  getAttachment,
  getMyTicket,
  getTicketForStaff,
  hashAccessToken,
  listMyTickets,
  listTickets,
  replyAsCustomer,
  replyAsStaff,
  setTicketPriority,
  setTicketStatus,
} from "@/server/support/service";

const NOW = new Date("2027-01-10T09:00:00Z");
const later = (minutes: number) => new Date(NOW.getTime() + minutes * 60_000);
const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3]);
const PDF = new TextEncoder().encode("%PDF-1.7 test");
const HTML = new TextEncoder().encode("<html><script>alert(1)</script>");

const admin: Staff = { id: "ada", email: "ada@example.com", role: "admin" };
const moderator: Staff = { id: "mo", email: "mo@example.com", role: "moderator" };
const input = {
  category: "payment",
  subject: "Charged twice?",
  message: "I think I was charged twice for one listing.",
};
const alice = { kind: "member", userId: "alice" } as const;
const guest = {
  kind: "guest",
  name: "Gil Guest",
  email: " Gil@Example.com ",
  visitorHash: "visitor-1",
} as const;

let conn: DbConnection;

beforeAll(async () => {
  conn = createDb({ pgliteDataDir: "memory://" });
  await conn.migrate();
  await conn.db.insert(user).values(
    ["alice", "bob", "ada", "mo"].map((id) => ({
      id,
      name: `${id} Smith`,
      email: `${id}@example.com`,
      emailVerified: true,
    })),
  );
});
afterAll(() => conn.close());
beforeEach(async () => {
  await conn.db.delete(supportTicket);
  await conn.db.delete(auditLog);
});

/** Opens a ticket and returns its row. */
async function open(
  requester: Parameters<typeof createTicket>[1] = alice,
  files: Parameters<typeof createTicket>[3] = [],
  now = NOW,
) {
  const res = await createTicket(conn.db, requester, input, files, now);
  if (!res.ok) throw new Error(JSON.stringify(res));
  const [row] = await conn.db
    .select()
    .from(supportTicket)
    .where(eq(supportTicket.reference, res.reference));
  return { ...res, id: row.id, row };
}

describe("attachments", () => {
  it("recognises files by their contents, not their name", () => {
    expect(sniffAttachmentType(PNG)).toBe("image/png");
    expect(sniffAttachmentType(PDF)).toBe("application/pdf");
    expect(sniffAttachmentType(HTML)).toBeNull();
    expect(checkFiles([{ name: "photo.png", bytes: HTML }])).toMatchObject({ ok: false });
    expect(checkFiles([{ name: "empty.png", bytes: new Uint8Array() }])).toMatchObject({
      ok: false,
    });
  });

  it("makes file names harmless", () => {
    expect(safeFileName("../../etc/invoice.html", "application/pdf")).toBe("invoice.pdf");
    expect(safeFileName('a"; x=<b>.png', "image/png")).toBe("a xb.png");
    expect(safeFileName("....", "image/jpeg")).toBe("file.jpg");
  });

  it("limits how many and how big", () => {
    const f = { name: "a.png", bytes: PNG };
    expect(checkFiles([f, f, f])).toMatchObject({ ok: true });
    expect(checkFiles([f, f, f, f])).toMatchObject({ ok: false });
    const big = new Uint8Array(SUPPORT_LIMITS.totalBytes + 1);
    big.set(PNG);
    expect(checkFiles([{ name: "big.png", bytes: big }])).toMatchObject({
      ok: false,
      error: expect.stringMatching(/4 MB/),
    });
  });
});

describe("opening a ticket", () => {
  it("saves it with a reference, a starting priority and the first message", async () => {
    const t = await open();
    expect(t.reference).toMatch(/^PP-[2-9A-Z]{8}$/);
    expect(t.accessToken).toBeNull();
    expect(t.row).toMatchObject({ status: "open", priority: "high", userId: "alice" });
    const mine = await getMyTicket(conn.db, { userId: "alice", reference: t.reference }, NOW);
    expect(mine?.messages).toMatchObject([{ kind: "customer", body: input.message }]);
  });

  it("explains what's missing", async () => {
    const res = await createTicket(
      conn.db,
      { ...guest, name: "", email: "nope" },
      { category: "", subject: "", message: "short" },
    );
    expect(res).toMatchObject({
      ok: false,
      fieldErrors: {
        category: expect.any(String),
        subject: expect.any(String),
        message: expect.any(String),
        name: expect.any(String),
        email: expect.any(String),
      },
    });
    expect(await conn.db.select().from(supportTicket)).toEqual([]);
  });

  it("opens one ticket when Send is clicked twice", async () => {
    const [a, b] = await Promise.all([
      createTicket(conn.db, alice, input, [], NOW),
      createTicket(conn.db, alice, input, [], NOW),
    ]);
    expect(a.ok && b.ok && a.reference === b.reference).toBe(true);
    expect(await conn.db.select().from(supportMessage)).toHaveLength(1);
  });

  it("limits tickets per day", async () => {
    for (let i = 0; i < SUPPORT_LIMITS.ticketsPerDay; i++) {
      const res = await createTicket(conn.db, alice, { ...input, subject: `No. ${i}` }, [], NOW);
      expect(res.ok).toBe(true);
    }
    expect(await createTicket(conn.db, alice, input, [], NOW)).toMatchObject({
      ok: false,
      error: expect.stringMatching(/tomorrow/),
    });
    expect((await createTicket(conn.db, alice, input, [], later(25 * 60))).ok).toBe(true);
  });

  it("keeps a guest's email apart from any account with the same address", async () => {
    await open({ ...guest, email: "alice@example.com" });
    expect(await listMyTickets(conn.db, "alice")).toEqual([]);
  });
});

describe("who can read a ticket", () => {
  it("only its owner, by account", async () => {
    const t = await open(alice, [{ name: "receipt.pdf", bytes: PDF }]);
    const ref = t.reference;
    expect(await getMyTicket(conn.db, { userId: "bob", reference: ref })).toBeNull();
    expect(await listMyTickets(conn.db, "bob")).toEqual([]);
    expect(
      await replyAsCustomer(conn.db, { userId: "bob" }, t.id, "Let me in", [], NOW),
    ).toMatchObject({ ok: false });

    const [file] = await conn.db.select().from(supportAttachment);
    expect(await getAttachment(conn.db, { userId: "bob" }, file.id)).toBeNull();
    expect(await getAttachment(conn.db, { token: "guess" }, file.id)).toBeNull();
    expect(await getAttachment(conn.db, { staffRole: "moderator" }, file.id)).toBeNull();
    expect(await getAttachment(conn.db, { staffRole: "user" }, file.id)).toBeNull();
    const got = await getAttachment(conn.db, { userId: "alice" }, file.id);
    expect(got).toMatchObject({ fileName: "receipt.pdf", contentType: "application/pdf" });
    expect(new Uint8Array(got!.data)).toEqual(PDF);
    expect(await getAttachment(conn.db, { staffRole: "admin" }, file.id)).not.toBeNull();
  });

  it("a guest only through their private link, which isn't stored", async () => {
    const t = await open(guest);
    expect(t.accessToken).toHaveLength(43);
    expect(t.row.accessTokenHash).toBe(hashAccessToken(t.accessToken!));
    expect(t.row.accessTokenHash).not.toContain(t.accessToken!);
    expect(t.row.guestEmail).toBe("gil@example.com");
    expect(await getMyTicket(conn.db, { token: t.accessToken! })).toMatchObject({ id: t.id });
    expect(await getMyTicket(conn.db, { token: `${t.accessToken}x` })).toBeNull();
    expect(await getMyTicket(conn.db, { token: "" })).toBeNull();
    const other = await open({ ...guest, visitorHash: "visitor-2" });
    expect(
      await replyAsCustomer(conn.db, { token: other.accessToken! }, t.id, "Not mine", [], NOW),
    ).toMatchObject({ ok: false });
  });

  it("no staff except admins", async () => {
    const t = await open();
    expect(await getTicketForStaff(conn.db, moderator, t.reference)).toBeNull();
    expect(await listTickets(conn.db, moderator)).toMatchObject({ rows: [], total: 0 });
    expect(await countTicketsByStatus(conn.db, moderator)).toMatchObject({ open: 0 });
    for (const res of [
      await replyAsStaff(conn.db, moderator, t.id, "Hi", "resolved"),
      await addNote(conn.db, moderator, t.id, "Hi"),
      await setTicketStatus(conn.db, moderator, t.id, "resolved"),
      await setTicketPriority(conn.db, moderator, t.id, "low"),
    ]) {
      expect(res).toMatchObject({ ok: false, error: expect.stringMatching(/Only admins/) });
    }
  });
});

describe("the conversation", () => {
  it("goes from open to answered, resolved and reopened", async () => {
    const t = await open();
    const sent = await replyAsStaff(
      conn.db,
      admin,
      t.id,
      "Which date was it?",
      "awaiting_customer",
      later(5),
    );
    expect(sent).toMatchObject({
      ok: true,
      notice: { reference: t.reference, email: "alice@example.com", guest: false },
    });
    expect(await countUnreadReplies(conn.db, "alice")).toBe(1);
    const read = await getMyTicket(conn.db, { userId: "alice", reference: t.reference }, later(6));
    expect(read).toMatchObject({ status: "awaiting_customer" });
    expect(read?.messages.map((m) => m.kind)).toEqual(["customer", "staff", "event"]);
    expect(await countUnreadReplies(conn.db, "alice")).toBe(0);

    await replyAsCustomer(conn.db, { userId: "alice" }, t.id, "9 January", [], later(10));
    expect((await getTicketForStaff(conn.db, admin, t.reference))?.status).toBe("open");

    await setTicketStatus(conn.db, admin, t.id, "resolved", later(20));
    expect((await getTicketForStaff(conn.db, admin, t.reference))?.resolvedAt).toEqual(later(20));
    expect(
      await replyAsCustomer(conn.db, { userId: "alice" }, t.id, "It’s back", [], later(30)),
    ).toEqual({ ok: true, reopened: true });
    const again = await getTicketForStaff(conn.db, admin, t.reference);
    expect(again).toMatchObject({ status: "open", resolvedAt: null });
    expect(again?.messages.at(-1)?.body).toMatch(/Reopened/);
    expect((await conn.db.select().from(auditLog)).map((a) => a.action)).toEqual([
      "support.status",
      "support.status",
    ]);
  });

  it("never shows customers internal notes or staff names", async () => {
    const t = await open();
    await addNote(conn.db, admin, t.id, "Looks like a duplicate webhook", later(1));
    await replyAsStaff(conn.db, admin, t.id, "We’re checking.", "in_progress", later(2));
    const mine = JSON.stringify(
      await getMyTicket(conn.db, { userId: "alice", reference: t.reference }),
    );
    expect(mine).not.toContain("duplicate webhook");
    expect(mine).not.toContain("ada");
    const staffView = await getTicketForStaff(conn.db, admin, t.reference);
    expect(staffView?.messages.map((m) => m.kind)).toContain("note");
    // A note alone isn't a reply, so the customer isn't told there is one.
    const quiet = await open({ kind: "member", userId: "bob" });
    await addNote(conn.db, admin, quiet.id, "Just a note", later(1));
    expect(await countUnreadReplies(conn.db, "bob")).toBe(0);
  });

  it("is found by ID, customer, words and filters", async () => {
    const t = await open();
    await open(guest);
    const find = async (f: Parameters<typeof listTickets>[2]) =>
      (await listTickets(conn.db, admin, f)).total;
    expect(await find({})).toBe(2);
    expect(await find({ q: t.reference.toLowerCase() })).toBe(1);
    expect(await find({ q: "gil@example" })).toBe(1);
    expect(await find({ q: "alice" })).toBe(1);
    expect(await find({ q: "charged twice for one" })).toBe(2);
    expect(await find({ q: "100%" })).toBe(0);
    expect(await find({ status: "resolved" })).toBe(0);
    expect(await find({ category: "payment", priority: "high" })).toBe(2);
    await setTicketPriority(conn.db, admin, t.id, "urgent", later(1));
    expect((await listTickets(conn.db, admin)).rows[0].reference).toBe(t.reference);
    expect(await countTicketsByStatus(conn.db, admin)).toMatchObject({ open: 2, resolved: 0 });
  });

  it("outlives the customer's account, without their details", async () => {
    await conn.db
      .insert(user)
      .values({ id: "tmp", name: "Tmp", email: "tmp@example.com", emailVerified: true });
    const t = await open({ kind: "member", userId: "tmp" });
    await conn.db.delete(user).where(eq(user.id, "tmp"));
    const kept = await getTicketForStaff(conn.db, admin, t.reference);
    expect(kept).toMatchObject({ member: null, guestEmail: null });
  });
});
