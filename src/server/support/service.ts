import { createHash, randomBytes, randomInt } from "node:crypto";
import { and, asc, count, desc, eq, gte, ilike, inArray, isNull, ne, or, sql } from "drizzle-orm";
import { z } from "zod";
import type { Database } from "@/db/create-db";
import { supportAttachment, supportMessage, supportTicket, user } from "@/db/schema";
import {
  PRIORITY_LABELS,
  safeFileName,
  sniffAttachmentType,
  STATUS_LABELS,
  SUPPORT_CATEGORIES,
  SUPPORT_CATEGORY_IDS,
  SUPPORT_LIMITS,
  SUPPORT_PRIORITIES,
  SUPPORT_STATUSES,
  type SupportStatus,
} from "@/lib/support";
import { hasPermission } from "@/server/auth/permissions";
import { audit, type Staff } from "@/server/moderation/service";

/**
 * Customer support tickets.
 *
 * Who can read a ticket:
 * - the member who opened it (by account),
 * - a guest holding the private link made when they sent it (by token hash),
 * - staff with support:manage.
 * Every read and write below takes one of those three and checks it in the
 * query itself, so a wrong id looks exactly like a ticket that doesn't exist.
 */

type Tx = Parameters<Parameters<Database["transaction"]>[0]>[0];

export type SupportResult<T = object> =
  ({ ok: true } & T) | { ok: false; error?: string; fieldErrors?: Record<string, string> };

const fail = (error: string) => ({ ok: false as const, error });
const HOUR = 3_600_000;
const DAY = 24 * HOUR;
/** A double click or a retry: the same words again within this time. */
const REPEAT_MS = 15_000;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type IncomingFile = { name: string; bytes: Uint8Array };
type CheckedFile = { fileName: string; contentType: string; data: Uint8Array };

/** How a customer proves a ticket is theirs. */
export type CustomerAccess = { userId: string } | { token: string };

const replySchema = z
  .string()
  .trim()
  .min(1, "Write a message first.")
  .max(SUPPORT_LIMITS.messageMax, "Keep it under 5,000 characters.");

const ticketInput = z.object({
  category: z.enum(SUPPORT_CATEGORY_IDS, "Choose what this is about."),
  subject: z
    .string()
    .trim()
    .min(3, "Add a short subject.")
    .max(SUPPORT_LIMITS.subjectMax, `Keep it under ${SUPPORT_LIMITS.subjectMax} characters.`),
  message: z
    .string()
    .trim()
    .min(SUPPORT_LIMITS.messageMin, "Tell us a little more (at least 10 characters).")
    .max(SUPPORT_LIMITS.messageMax, "Keep it under 5,000 characters."),
});

const guestInput = z.object({
  name: z.string().trim().min(2, "Enter your name.").max(80, "Keep it under 80 characters."),
  email: z
    .string()
    .trim()
    .toLowerCase()
    .max(254, "That email address is too long.")
    .pipe(z.email("Enter a valid email address.")),
});

export type TicketInput = { category: string; subject: string; message: string };
export type Requester =
  | { kind: "member"; userId: string }
  | { kind: "guest"; name: string; email: string; visitorHash: string };

function collect(...errors: (z.ZodError | undefined)[]) {
  const out: Record<string, string> = {};
  for (const e of errors) {
    for (const issue of e?.issues ?? []) out[String(issue.path[0] ?? "form")] ??= issue.message;
  }
  return out;
}

/** Checks files by their contents. The browser's name and type are never trusted. */
export function checkFiles(
  files: IncomingFile[],
): { ok: true; files: CheckedFile[] } | { ok: false; error: string } {
  if (files.length > SUPPORT_LIMITS.files) {
    return fail(`Attach up to ${SUPPORT_LIMITS.files} files.`);
  }
  if (files.reduce((sum, f) => sum + f.bytes.byteLength, 0) > SUPPORT_LIMITS.totalBytes) {
    return fail("The files are too big. Keep them under 4 MB in total.");
  }
  const checked: CheckedFile[] = [];
  for (const f of files) {
    if (f.bytes.byteLength === 0) return fail("One of the files is empty.");
    const contentType = sniffAttachmentType(f.bytes);
    if (!contentType) return fail("Only PNG, JPG, WebP and PDF files can be attached.");
    checked.push({ fileName: safeFileName(f.name, contentType), contentType, data: f.bytes });
  }
  return { ok: true, files: checked };
}

/** No 0/O, 1/I/L or U, so a reference survives being read out or copied by hand. */
const REF_ALPHABET = "23456789ABCDEFGHJKMNPQRSTVWXYZ";
const REFERENCE = /^PP-[0-9A-Z]{8}$/;
function newReference() {
  let out = "PP-";
  for (let i = 0; i < 8; i++) out += REF_ALPHABET[randomInt(REF_ALPHABET.length)];
  return out;
}

export function hashAccessToken(token: string) {
  return createHash("sha256").update(`support-ticket|${token}`).digest("base64url");
}

function ownedBy(access: CustomerAccess) {
  return "userId" in access
    ? eq(supportTicket.userId, access.userId)
    : eq(supportTicket.accessTokenHash, hashAccessToken(access.token));
}

async function insertMessage(
  tx: Tx,
  values: {
    ticketId: string;
    kind: "customer" | "staff" | "note" | "event";
    authorId: string | null;
    body: string;
    createdAt: Date;
  },
  files: CheckedFile[] = [],
) {
  const [m] = await tx.insert(supportMessage).values(values).returning({ id: supportMessage.id });
  if (files.length) {
    await tx.insert(supportAttachment).values(
      files.map((f) => ({
        messageId: m.id,
        fileName: f.fileName,
        contentType: f.contentType,
        sizeBytes: f.data.byteLength,
        data: f.data,
        createdAt: values.createdAt,
      })),
    );
  }
}

// ---------------------------------------------------------------------------
// Customers
// ---------------------------------------------------------------------------

export async function createTicket(
  db: Database,
  requester: Requester,
  input: TicketInput,
  incoming: IncomingFile[] = [],
  now = new Date(),
): Promise<
  SupportResult<{ reference: string; subject: string; accessToken: string | null; repeat: boolean }>
> {
  const parsed = ticketInput.safeParse(input);
  const guest = requester.kind === "guest" ? guestInput.safeParse(requester) : null;
  if (!parsed.success || (guest && !guest.success)) {
    return { ok: false, fieldErrors: collect(parsed.error, guest?.error) };
  }
  const files = checkFiles(incoming);
  if (!files.ok) return { ok: false, fieldErrors: { files: files.error } };
  const d = parsed.data;

  const mine =
    requester.kind === "member"
      ? eq(supportTicket.userId, requester.userId)
      : and(isNull(supportTicket.userId), eq(supportTicket.visitorHash, requester.visitorHash));
  const accessToken = requester.kind === "guest" ? randomBytes(32).toString("base64url") : null;

  return db.transaction(async (tx) => {
    // One at a time per sender, so clicking Send twice can't slip past the checks below.
    const lockKey = requester.kind === "member" ? requester.userId : requester.visitorHash;
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${`support:${lockKey}`}))`);

    const recent = await tx
      .select({
        id: supportTicket.id,
        reference: supportTicket.reference,
        subject: supportTicket.subject,
        guestEmail: supportTicket.guestEmail,
        createdAt: supportTicket.createdAt,
      })
      .from(supportTicket)
      .where(and(mine, gte(supportTicket.createdAt, new Date(now.getTime() - DAY))));
    const repeat = recent.find(
      (t) =>
        t.subject === d.subject &&
        t.guestEmail === (guest?.data?.email ?? null) &&
        now.getTime() - t.createdAt.getTime() < REPEAT_MS,
    );
    if (repeat) {
      // A guest's first link can't be shown again (only its hash is kept), so
      // replace it: the answer the browser shows last is the one that works.
      if (accessToken) {
        await tx
          .update(supportTicket)
          .set({ accessTokenHash: hashAccessToken(accessToken) })
          .where(eq(supportTicket.id, repeat.id));
      }
      return {
        ok: true as const,
        reference: repeat.reference,
        subject: d.subject,
        accessToken,
        repeat: true,
      };
    }
    const limit =
      requester.kind === "member"
        ? SUPPORT_LIMITS.ticketsPerDay
        : SUPPORT_LIMITS.guestTicketsPerDay;
    if (recent.length >= limit) {
      return fail(
        requester.kind === "member"
          ? "You’ve opened several requests today. Please add to one of them instead, or try again tomorrow."
          : "You’ve sent several requests today. Please use the private link from your last one, or try again tomorrow.",
      );
    }

    const reference = newReference();
    const [t] = await tx
      .insert(supportTicket)
      .values({
        reference,
        userId: requester.kind === "member" ? requester.userId : null,
        guestName: guest?.data?.name ?? null,
        guestEmail: guest?.data?.email ?? null,
        visitorHash: requester.kind === "guest" ? requester.visitorHash : null,
        accessTokenHash: accessToken && hashAccessToken(accessToken),
        category: d.category,
        subject: d.subject,
        priority: SUPPORT_CATEGORIES.find((c) => c.id === d.category)!.priority,
        lastMessageAt: now,
        customerReadAt: now,
        createdAt: now,
        updatedAt: now,
      })
      .returning({ id: supportTicket.id });
    await insertMessage(
      tx,
      {
        ticketId: t.id,
        kind: "customer",
        authorId: requester.kind === "member" ? requester.userId : null,
        body: d.message,
        createdAt: now,
      },
      files.files,
    );
    return { ok: true as const, reference, subject: d.subject, accessToken, repeat: false };
  });
}

/** The member's own tickets, newest activity first. */
export async function listMyTickets(db: Database, userId: string) {
  const rows = await db
    .select({
      reference: supportTicket.reference,
      category: supportTicket.category,
      subject: supportTicket.subject,
      status: supportTicket.status,
      lastMessageAt: supportTicket.lastMessageAt,
      lastMessageBy: supportTicket.lastMessageBy,
      customerReadAt: supportTicket.customerReadAt,
      createdAt: supportTicket.createdAt,
    })
    .from(supportTicket)
    .where(eq(supportTicket.userId, userId))
    .orderBy(desc(supportTicket.lastMessageAt))
    .limit(200);
  return rows.map(({ customerReadAt, ...t }) => ({
    ...t,
    unread: t.lastMessageBy === "staff" && (!customerReadAt || customerReadAt < t.lastMessageAt),
  }));
}

/** Tickets with a reply the member hasn't opened yet. */
export async function countUnreadReplies(db: Database, userId: string) {
  const [{ n }] = await db
    .select({ n: count() })
    .from(supportTicket)
    .where(
      and(
        eq(supportTicket.userId, userId),
        eq(supportTicket.lastMessageBy, "staff"),
        or(
          isNull(supportTicket.customerReadAt),
          sql`${supportTicket.customerReadAt} < ${supportTicket.lastMessageAt}`,
        ),
      ),
    );
  return n;
}

async function loadThread(db: Database, ticketId: string, includeNotes: boolean) {
  const messages = await db
    .select({
      id: supportMessage.id,
      kind: supportMessage.kind,
      body: supportMessage.body,
      createdAt: supportMessage.createdAt,
      authorName: user.name,
    })
    .from(supportMessage)
    .leftJoin(user, eq(user.id, supportMessage.authorId))
    .where(
      and(
        eq(supportMessage.ticketId, ticketId),
        includeNotes ? undefined : ne(supportMessage.kind, "note"),
      ),
    )
    .orderBy(asc(supportMessage.createdAt), asc(supportMessage.id));
  const files = messages.length
    ? await db
        .select({
          id: supportAttachment.id,
          messageId: supportAttachment.messageId,
          fileName: supportAttachment.fileName,
          contentType: supportAttachment.contentType,
          sizeBytes: supportAttachment.sizeBytes,
        })
        .from(supportAttachment)
        .where(
          inArray(
            supportAttachment.messageId,
            messages.map((m) => m.id),
          ),
        )
    : [];
  return messages.map((m) => ({ ...m, files: files.filter((f) => f.messageId === m.id) }));
}

/**
 * One ticket with its conversation, for its owner. Internal notes and staff
 * names are never included. Null if it doesn't exist or isn't theirs.
 * A guest's link is for one ticket, so it needs no reference.
 */
export async function getMyTicket(
  db: Database,
  access: { userId: string; reference: string } | { token: string },
  now = new Date(),
) {
  if ("userId" in access && !REFERENCE.test(access.reference)) return null;
  const [t] = await db
    .select({
      id: supportTicket.id,
      reference: supportTicket.reference,
      category: supportTicket.category,
      subject: supportTicket.subject,
      status: supportTicket.status,
      createdAt: supportTicket.createdAt,
    })
    .from(supportTicket)
    .where(
      and(
        ownedBy(access),
        "userId" in access ? eq(supportTicket.reference, access.reference) : undefined,
      ),
    );
  if (!t) return null;
  const messages = (await loadThread(db, t.id, false)).map((m) => ({
    id: m.id,
    kind: m.kind,
    body: m.body,
    createdAt: m.createdAt,
    files: m.files,
  }));
  await db.update(supportTicket).set({ customerReadAt: now }).where(eq(supportTicket.id, t.id));
  return { ...t, messages };
}

/** A customer's follow-up. Reopens a resolved ticket. */
export async function replyAsCustomer(
  db: Database,
  access: CustomerAccess,
  ticketId: string,
  rawBody: string,
  incoming: IncomingFile[] = [],
  now = new Date(),
): Promise<SupportResult<{ reopened: boolean }>> {
  const body = replySchema.safeParse(rawBody);
  if (!body.success) return fail(body.error.issues[0].message);
  const files = checkFiles(incoming);
  if (!files.ok) return fail(files.error);
  if (!UUID.test(ticketId)) return fail("We couldn’t find that request.");

  return db.transaction(async (tx) => {
    const [t] = await tx
      .select()
      .from(supportTicket)
      .where(and(eq(supportTicket.id, ticketId), ownedBy(access)))
      .for("update");
    if (!t) return fail("We couldn’t find that request.");

    const recent = await tx
      .select({ body: supportMessage.body, createdAt: supportMessage.createdAt })
      .from(supportMessage)
      .where(
        and(
          "userId" in access
            ? eq(supportMessage.authorId, access.userId)
            : eq(supportMessage.ticketId, t.id),
          eq(supportMessage.kind, "customer"),
          gte(supportMessage.createdAt, new Date(now.getTime() - HOUR)),
        ),
      );
    if (
      recent.some((m) => m.body === body.data && now.getTime() - m.createdAt.getTime() < REPEAT_MS)
    ) {
      return { ok: true as const, reopened: false };
    }
    if (recent.length >= SUPPORT_LIMITS.messagesPerHour) {
      return fail("You’ve sent a lot of messages in the last hour. Please wait a while.");
    }

    const reopened = t.status === "resolved";
    await insertMessage(
      tx,
      { ticketId: t.id, kind: "customer", authorId: t.userId, body: body.data, createdAt: now },
      files.files,
    );
    if (reopened) {
      await insertMessage(tx, {
        ticketId: t.id,
        kind: "event",
        authorId: null,
        body: "Reopened by a new message",
        createdAt: new Date(now.getTime() + 1),
      });
    }
    await tx
      .update(supportTicket)
      .set({
        // Work already under way stays "In Progress"; anything else needs a look.
        status: t.status === "in_progress" ? "in_progress" : "open",
        resolvedAt: null,
        lastMessageAt: now,
        lastMessageBy: "customer",
        customerReadAt: now,
        updatedAt: now,
      })
      .where(eq(supportTicket.id, t.id));
    return { ok: true as const, reopened };
  });
}

/** A file, for the ticket's owner or support staff. Null for everyone else. */
export async function getAttachment(
  db: Database,
  access: CustomerAccess | { staffRole: string | null | undefined },
  attachmentId: string,
) {
  if (!UUID.test(attachmentId)) return null;
  const asStaff = "staffRole" in access;
  if (asStaff && !hasPermission(access.staffRole, "support:manage")) return null;
  const [f] = await db
    .select({
      fileName: supportAttachment.fileName,
      contentType: supportAttachment.contentType,
      data: supportAttachment.data,
    })
    .from(supportAttachment)
    .innerJoin(supportMessage, eq(supportMessage.id, supportAttachment.messageId))
    .innerJoin(supportTicket, eq(supportTicket.id, supportMessage.ticketId))
    .where(and(eq(supportAttachment.id, attachmentId), asStaff ? undefined : ownedBy(access)));
  return f ?? null;
}

// ---------------------------------------------------------------------------
// Staff
// ---------------------------------------------------------------------------

function denied(staff: Staff) {
  return hasPermission(staff.role, "support:manage")
    ? null
    : fail("Only admins can work on support tickets.");
}

export type TicketFilters = {
  q?: string;
  status?: string;
  category?: string;
  priority?: string;
  page?: number;
};
export const TICKETS_PER_PAGE = 25;

const oneOf = <T extends string>(list: readonly T[], v: string | undefined) =>
  list.find((x) => x === v);

export async function listTickets(db: Database, staff: Staff, f: TicketFilters = {}) {
  if (denied(staff)) return { rows: [], total: 0, page: 1, pages: 1 };
  const conditions = [];
  const status = oneOf(SUPPORT_STATUSES, f.status);
  const category = oneOf(SUPPORT_CATEGORY_IDS, f.category);
  const priority = oneOf(SUPPORT_PRIORITIES, f.priority);
  if (status) conditions.push(eq(supportTicket.status, status));
  if (category) conditions.push(eq(supportTicket.category, category));
  if (priority) conditions.push(eq(supportTicket.priority, priority));
  const q = f.q?.trim().slice(0, 100);
  if (q) {
    const like = `%${q.replace(/[\\%_]/g, "\\$&")}%`;
    conditions.push(
      or(
        ilike(supportTicket.reference, like),
        ilike(supportTicket.subject, like),
        ilike(supportTicket.guestName, like),
        ilike(supportTicket.guestEmail, like),
        ilike(user.name, like),
        ilike(user.email, like),
        sql`exists (select 1 from "support_message" m where m.ticket_id = "support_ticket"."id" and m.body ilike ${like})`,
      ),
    );
  }
  const where = and(...conditions);
  const [{ total }] = await db
    .select({ total: count() })
    .from(supportTicket)
    .leftJoin(user, eq(user.id, supportTicket.userId))
    .where(where);
  const pages = Math.max(1, Math.ceil(total / TICKETS_PER_PAGE));
  const page = Math.min(Math.max(1, Math.trunc(f.page ?? 1) || 1), pages);
  const rows = await db
    .select({
      reference: supportTicket.reference,
      category: supportTicket.category,
      subject: supportTicket.subject,
      status: supportTicket.status,
      priority: supportTicket.priority,
      lastMessageAt: supportTicket.lastMessageAt,
      lastMessageBy: supportTicket.lastMessageBy,
      createdAt: supportTicket.createdAt,
      memberName: user.name,
      memberEmail: user.email,
      guestName: supportTicket.guestName,
      guestEmail: supportTicket.guestEmail,
    })
    .from(supportTicket)
    .leftJoin(user, eq(user.id, supportTicket.userId))
    .where(where)
    // What needs us first: waiting on staff, then most urgent, then waiting longest.
    .orderBy(
      sql`case ${supportTicket.status} when 'open' then 0 when 'in_progress' then 1 when 'awaiting_customer' then 2 else 3 end`,
      desc(supportTicket.priority),
      sql`case when ${supportTicket.status} = 'resolved' then null else ${supportTicket.lastMessageAt} end asc nulls last`,
      desc(supportTicket.lastMessageAt),
    )
    .limit(TICKETS_PER_PAGE)
    .offset((page - 1) * TICKETS_PER_PAGE);
  return { rows, total, page, pages };
}

export async function countTicketsByStatus(db: Database, staff: Staff) {
  const counts: Record<SupportStatus, number> = {
    open: 0,
    in_progress: 0,
    awaiting_customer: 0,
    resolved: 0,
  };
  if (denied(staff)) return counts;
  const rows = await db
    .select({ status: supportTicket.status, n: count() })
    .from(supportTicket)
    .groupBy(supportTicket.status);
  for (const r of rows) counts[r.status] = r.n;
  return counts;
}

export async function getTicketForStaff(db: Database, staff: Staff, reference: string) {
  if (denied(staff) || !REFERENCE.test(reference)) return null;
  const [t] = await db
    .select({
      id: supportTicket.id,
      reference: supportTicket.reference,
      category: supportTicket.category,
      subject: supportTicket.subject,
      status: supportTicket.status,
      priority: supportTicket.priority,
      createdAt: supportTicket.createdAt,
      updatedAt: supportTicket.updatedAt,
      resolvedAt: supportTicket.resolvedAt,
      guestName: supportTicket.guestName,
      guestEmail: supportTicket.guestEmail,
      member: {
        id: user.id,
        name: user.name,
        email: user.email,
        emailVerified: user.emailVerified,
        createdAt: user.createdAt,
        banned: user.banned,
      },
      otherTickets: sql<number>`(select count(*)::int from "support_ticket" o where o.user_id = "support_ticket"."user_id" and o.id <> "support_ticket"."id")`,
    })
    .from(supportTicket)
    .leftJoin(user, eq(user.id, supportTicket.userId))
    .where(eq(supportTicket.reference, reference));
  if (!t) return null;
  return { ...t, messages: await loadThread(db, t.id, true) };
}

async function lockTicket(tx: Tx, ticketId: string) {
  if (!UUID.test(ticketId)) return undefined;
  const [t] = await tx
    .select()
    .from(supportTicket)
    .where(eq(supportTicket.id, ticketId))
    .for("update");
  return t;
}

async function changeStatus(
  tx: Tx,
  staff: Staff,
  t: { id: string; reference: string; status: SupportStatus },
  status: SupportStatus,
  now: Date,
) {
  if (t.status === status) return;
  await tx
    .update(supportTicket)
    .set({ status, resolvedAt: status === "resolved" ? now : null, updatedAt: now })
    .where(eq(supportTicket.id, t.id));
  // A moment later than any message sent with it, so the order stays right.
  await insertMessage(tx, {
    ticketId: t.id,
    kind: "event",
    authorId: staff.id,
    body:
      status === "resolved"
        ? "Marked as Resolved"
        : t.status === "resolved"
          ? `Reopened as ${STATUS_LABELS[status]}`
          : `Status changed to ${STATUS_LABELS[status]}`,
    createdAt: new Date(now.getTime() + 1),
  });
  await audit(
    tx,
    staff,
    {
      action: "support.status",
      targetType: "support_ticket",
      targetId: t.reference,
      details: { from: t.status, to: status },
    },
    now,
  );
}

/** Who to tell about a reply, for the email. */
export type ReplyNotice = {
  reference: string;
  subject: string;
  email: string | null;
  guest: boolean;
};

/** A public reply. `next` is the status the ticket moves to. */
export async function replyAsStaff(
  db: Database,
  staff: Staff,
  ticketId: string,
  rawBody: string,
  next: string,
  now = new Date(),
): Promise<SupportResult<{ notice: ReplyNotice }>> {
  const no = denied(staff);
  if (no) return no;
  const body = replySchema.safeParse(rawBody);
  if (!body.success) return fail(body.error.issues[0].message);
  const status = oneOf(SUPPORT_STATUSES, next);
  if (!status) return fail("Choose a status.");
  return db.transaction(async (tx) => {
    const t = await lockTicket(tx, ticketId);
    if (!t) return fail("That ticket no longer exists.");
    const [last] = await tx
      .select({ body: supportMessage.body, createdAt: supportMessage.createdAt })
      .from(supportMessage)
      .where(and(eq(supportMessage.ticketId, t.id), eq(supportMessage.kind, "staff")))
      .orderBy(desc(supportMessage.createdAt))
      .limit(1);
    if (last && last.body === body.data && now.getTime() - last.createdAt.getTime() < REPEAT_MS) {
      return fail("That reply was already sent.");
    }
    await insertMessage(tx, {
      ticketId: t.id,
      kind: "staff",
      authorId: staff.id,
      body: body.data,
      createdAt: now,
    });
    await changeStatus(tx, staff, t, status, now);
    await tx
      .update(supportTicket)
      .set({ lastMessageAt: now, lastMessageBy: "staff", updatedAt: now })
      .where(eq(supportTicket.id, t.id));
    const [owner] = t.userId
      ? await tx.select({ email: user.email }).from(user).where(eq(user.id, t.userId))
      : [];
    return {
      ok: true as const,
      notice: {
        reference: t.reference,
        subject: t.subject,
        email: owner?.email ?? t.guestEmail,
        guest: !t.userId,
      },
    };
  });
}

export async function setTicketStatus(
  db: Database,
  staff: Staff,
  ticketId: string,
  next: string,
  now = new Date(),
): Promise<SupportResult> {
  const no = denied(staff);
  if (no) return no;
  const status = oneOf(SUPPORT_STATUSES, next);
  if (!status) return fail("Choose a status.");
  return db.transaction(async (tx) => {
    const t = await lockTicket(tx, ticketId);
    if (!t) return fail("That ticket no longer exists.");
    await changeStatus(tx, staff, t, status, now);
    return { ok: true as const };
  });
}

export async function setTicketPriority(
  db: Database,
  staff: Staff,
  ticketId: string,
  next: string,
  now = new Date(),
): Promise<SupportResult> {
  const no = denied(staff);
  if (no) return no;
  const priority = oneOf(SUPPORT_PRIORITIES, next);
  if (!priority) return fail("Choose a priority.");
  return db.transaction(async (tx) => {
    const t = await lockTicket(tx, ticketId);
    if (!t) return fail("That ticket no longer exists.");
    if (t.priority === priority) return { ok: true as const };
    await tx
      .update(supportTicket)
      .set({ priority, updatedAt: now })
      .where(eq(supportTicket.id, t.id));
    await audit(
      tx,
      staff,
      {
        action: "support.priority",
        targetType: "support_ticket",
        targetId: t.reference,
        details: { from: PRIORITY_LABELS[t.priority], to: PRIORITY_LABELS[priority] },
      },
      now,
    );
    return { ok: true as const };
  });
}

/** A note only staff can see. Doesn't change the status or tell the customer. */
export async function addNote(
  db: Database,
  staff: Staff,
  ticketId: string,
  rawBody: string,
  now = new Date(),
): Promise<SupportResult> {
  const no = denied(staff);
  if (no) return no;
  const body = replySchema.safeParse(rawBody);
  if (!body.success) return fail(body.error.issues[0].message);
  return db.transaction(async (tx) => {
    const t = await lockTicket(tx, ticketId);
    if (!t) return fail("That ticket no longer exists.");
    await insertMessage(tx, {
      ticketId: t.id,
      kind: "note",
      authorId: staff.id,
      body: body.data,
      createdAt: now,
    });
    await tx.update(supportTicket).set({ updatedAt: now }).where(eq(supportTicket.id, t.id));
    return { ok: true as const };
  });
}
