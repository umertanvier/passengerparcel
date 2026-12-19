import { aliasedTable, and, count, desc, eq, gt, gte, inArray, isNull, or, sql } from "drizzle-orm";
import { z } from "zod";
import type { Database } from "@/db/create-db";
import {
  city,
  conversation,
  listing,
  listingContact,
  message,
  report,
  user,
  userBlock,
} from "@/db/schema";
import { publicName } from "@/lib/format";
import { MESSAGE_MAX_LENGTH } from "@/lib/messaging";
import { hasPermission } from "@/server/auth/permissions";
import {
  audit,
  MAX_REPORTS_PER_DAY,
  REPORT_REASONS,
  type ReportReason,
  type Staff,
} from "@/server/moderation/service";

export const MESSAGE_LIMITS = {
  maxLength: MESSAGE_MAX_LENGTH,
  /** New conversations one member can start in 24 hours. */
  newConversationsPerDay: 10,
  messagesPerHour: 40,
  /** Messages allowed before the other person has replied at all. */
  beforeFirstReply: 3,
} as const;

export type MessagingResult<T = object> = ({ ok: true } & T) | { ok: false; error: string };

const fail = (error: string) => ({ ok: false as const, error });

const bodySchema = z
  .string()
  .trim()
  .min(1, "Write a message first.")
  .max(
    MESSAGE_LIMITS.maxLength,
    `Keep messages under ${MESSAGE_LIMITS.maxLength.toLocaleString("en-GB")} characters.`,
  );

const originCity = aliasedTable(city, "origin_city");
const destinationCity = aliasedTable(city, "destination_city");
const enquirerUser = aliasedTable(user, "enquirer_user");
const publisherUser = aliasedTable(user, "publisher_user");

const labelDate = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "UTC",
});

function isSuspended(u: { banned: boolean | null; banExpires: Date | null }, now: Date) {
  return Boolean(u.banned) && (!u.banExpires || u.banExpires > now);
}

/** Has either person blocked the other? */
export async function isBlockedBetween(db: Database, a: string, b: string) {
  const [row] = await db
    .select({ blockerId: userBlock.blockerId })
    .from(userBlock)
    .where(
      or(
        and(eq(userBlock.blockerId, a), eq(userBlock.blockedId, b)),
        and(eq(userBlock.blockerId, b), eq(userBlock.blockedId, a)),
      ),
    )
    .limit(1);
  return Boolean(row);
}

/** How long the same words from the same person count as one message sent twice. */
const REPEAT_SEND_MS = 10_000;

async function sentSince(db: Database, userId: string, since: Date) {
  const [{ n }] = await db
    .select({ n: count() })
    .from(message)
    .where(and(eq(message.senderId, userId), gte(message.createdAt, since)));
  return n;
}

/** A double click or a retry: these exact words were sent here moments ago. */
async function isRepeat(
  db: Pick<Database, "select">,
  userId: string,
  conversationId: string,
  body: string,
  now: Date,
) {
  const [row] = await db
    .select({ id: message.id })
    .from(message)
    .where(
      and(
        eq(message.conversationId, conversationId),
        eq(message.senderId, userId),
        eq(message.body, body),
        gte(message.createdAt, new Date(now.getTime() - REPEAT_SEND_MS)),
      ),
    )
    .limit(1);
  return Boolean(row);
}

// ---------------------------------------------------------------------------
// Starting and sending
// ---------------------------------------------------------------------------

/** What the listing page should offer this viewer. */
export async function messagingStateForListing(
  db: Database,
  viewerId: string,
  listingId: string,
): Promise<{ conversationId: string | null; blocked: boolean }> {
  const [existing] = await db
    .select({ id: conversation.id, publisherId: conversation.publisherId })
    .from(conversation)
    .where(and(eq(conversation.listingId, listingId), eq(conversation.enquirerId, viewerId)));
  const [l] = await db
    .select({ publisherId: listing.publisherId })
    .from(listing)
    .where(eq(listing.id, listingId));
  const blocked = l ? await isBlockedBetween(db, viewerId, l.publisherId) : false;
  return { conversationId: existing?.id ?? null, blocked };
}

/**
 * A signed-in member messages the traveller about a live listing that offers
 * website messaging. A second enquiry about the same listing continues the
 * same conversation.
 */
export async function startConversation(
  db: Database,
  args: { userId: string; listingId: string; body: string },
  now = new Date(),
): Promise<MessagingResult<{ conversationId: string; recipientId: string }>> {
  const body = bodySchema.safeParse(args.body);
  if (!body.success) return fail(body.error.issues[0].message);

  const [l] = await db
    .select({
      id: listing.id,
      publisherId: listing.publisherId,
      status: listing.status,
      expiresAt: listing.expiresAt,
      isDemo: listing.isDemo,
      departureDate: listing.departureDate,
      kind: listing.kind,
      itemName: listing.itemName,
      neededByDate: listing.neededByDate,
      origin: originCity.name,
      destination: destinationCity.name,
      banned: user.banned,
      banExpires: user.banExpires,
    })
    .from(listing)
    .innerJoin(originCity, eq(originCity.id, listing.originCityId))
    .innerJoin(destinationCity, eq(destinationCity.id, listing.destinationCityId))
    .innerJoin(user, eq(user.id, listing.publisherId))
    .where(eq(listing.id, args.listingId));
  if (!l || l.status !== "published" || l.expiresAt <= now || isSuspended(l, now)) {
    return fail("This listing isn’t taking enquiries.");
  }
  if (l.isDemo) return fail("This is a sample listing, so there’s no one to message.");
  if (l.publisherId === args.userId) return fail("This is your own listing.");

  const [offersMessaging] = await db
    .select({ id: listingContact.id })
    .from(listingContact)
    .where(and(eq(listingContact.listingId, l.id), eq(listingContact.method, "messaging")));
  if (!offersMessaging) return fail("This traveller doesn’t take messages on PassengerParcel.");

  const [existing] = await db
    .select({ id: conversation.id })
    .from(conversation)
    .where(and(eq(conversation.listingId, l.id), eq(conversation.enquirerId, args.userId)));
  if (existing) {
    const sent = await sendMessage(
      db,
      { userId: args.userId, conversationId: existing.id, body: body.data },
      now,
    );
    return sent.ok ? { ok: true, conversationId: existing.id, recipientId: l.publisherId } : sent;
  }

  if (await isBlockedBetween(db, args.userId, l.publisherId)) {
    return fail("You can’t message this member.");
  }
  const [{ n: started }] = await db
    .select({ n: count() })
    .from(conversation)
    .where(
      and(
        eq(conversation.enquirerId, args.userId),
        gte(conversation.createdAt, new Date(now.getTime() - 86_400_000)),
      ),
    );
  if (started >= MESSAGE_LIMITS.newConversationsPerDay) {
    return fail("You’ve contacted a lot of travellers today. Please try again tomorrow.");
  }
  if (
    (await sentSince(db, args.userId, new Date(now.getTime() - 3600_000))) >=
    MESSAGE_LIMITS.messagesPerHour
  ) {
    return fail("You’ve sent a lot of messages in the last hour. Please wait a while.");
  }

  const day = (d: string) => labelDate.format(new Date(`${d}T00:00:00Z`));
  const label =
    l.kind === "request"
      ? `Parcel request: ${l.itemName}, ${l.origin} → ${l.destination}, by ${day(l.neededByDate ?? "")}`
      : `${l.origin} → ${l.destination}, ${day(l.departureDate ?? "")}`;
  const conversationId = await db.transaction(async (tx) => {
    const [c] = await tx
      .insert(conversation)
      .values({
        listingId: l.id,
        listingLabel: label,
        enquirerId: args.userId,
        publisherId: l.publisherId,
        lastMessageAt: now,
        enquirerReadAt: now,
        createdAt: now,
      })
      .onConflictDoNothing({ target: [conversation.listingId, conversation.enquirerId] })
      .returning({ id: conversation.id });
    if (!c) return null;
    await tx
      .insert(message)
      .values({ conversationId: c.id, senderId: args.userId, body: body.data, createdAt: now });
    return c.id;
  });
  // The same person's other click got there first: carry on in that conversation.
  if (!conversationId) return startConversation(db, args, now);
  return { ok: true, conversationId, recipientId: l.publisherId };
}

type Side = "enquirer" | "publisher";

async function loadParticipant(db: Database, userId: string, conversationId: string) {
  const [c] = await db
    .select()
    .from(conversation)
    .where(
      and(
        eq(conversation.id, conversationId),
        or(eq(conversation.enquirerId, userId), eq(conversation.publisherId, userId)),
      ),
    );
  if (!c) return null;
  const side: Side = c.enquirerId === userId ? "enquirer" : "publisher";
  const otherId = side === "enquirer" ? c.publisherId : c.enquirerId;
  return { c, side, otherId };
}

/** Why this member can't reply, or null if they can. */
async function replyBlocker(db: Database, userId: string, otherId: string | null, now: Date) {
  if (!otherId) return "This member has deleted their account, so you can’t reply.";
  const [other] = await db
    .select({ banned: user.banned, banExpires: user.banExpires })
    .from(user)
    .where(eq(user.id, otherId));
  if (!other) return "This member has deleted their account, so you can’t reply.";
  if (isSuspended(other, now)) return "This member’s account isn’t active right now.";
  if (await isBlockedBetween(db, userId, otherId)) return "You can’t message this member.";
  return null;
}

export async function sendMessage(
  db: Database,
  args: { userId: string; conversationId: string; body: string },
  now = new Date(),
): Promise<MessagingResult<{ recipientId: string }>> {
  const body = bodySchema.safeParse(args.body);
  if (!body.success) return fail(body.error.issues[0].message);
  const p = await loadParticipant(db, args.userId, args.conversationId);
  if (!p) return fail("Conversation not found.");
  const blocker = await replyBlocker(db, args.userId, p.otherId, now);
  if (blocker) return fail(blocker);

  if (
    (await sentSince(db, args.userId, new Date(now.getTime() - 3600_000))) >=
    MESSAGE_LIMITS.messagesPerHour
  ) {
    return fail("You’ve sent a lot of messages in the last hour. Please wait a while.");
  }
  if (await isRepeat(db, args.userId, p.c.id, body.data, now)) {
    return { ok: true, recipientId: p.otherId! };
  }
  const [{ mine }] = await db
    .select({ mine: count() })
    .from(message)
    .where(and(eq(message.conversationId, p.c.id), eq(message.senderId, args.userId)));
  const [{ theirs }] = await db
    .select({ theirs: count() })
    .from(message)
    .where(and(eq(message.conversationId, p.c.id), eq(message.senderId, p.otherId!)));
  if (theirs === 0 && mine >= MESSAGE_LIMITS.beforeFirstReply) {
    return fail("Please wait for a reply before sending more messages.");
  }

  await db.transaction(async (tx) => {
    // One at a time per conversation, so two identical sends can't both pass.
    await tx
      .select({ id: conversation.id })
      .from(conversation)
      .where(eq(conversation.id, p.c.id))
      .for("update");
    if (await isRepeat(tx, args.userId, p.c.id, body.data, now)) return;
    await tx
      .insert(message)
      .values({ conversationId: p.c.id, senderId: args.userId, body: body.data, createdAt: now });
    await tx
      .update(conversation)
      .set(
        p.side === "enquirer"
          ? { lastMessageAt: now, enquirerReadAt: now }
          : { lastMessageAt: now, publisherReadAt: now },
      )
      .where(eq(conversation.id, p.c.id));
  });
  return { ok: true, recipientId: p.otherId! };
}

/**
 * Claims the right to email the recipient about new messages: once per
 * unread streak (again only after they've read the conversation). Returns
 * their email, or null if no email should be sent.
 */
export async function claimNewMessageEmail(
  db: Database,
  conversationId: string,
  recipientId: string,
  now = new Date(),
) {
  const [c] = await db
    .select({ enquirerId: conversation.enquirerId })
    .from(conversation)
    .where(eq(conversation.id, conversationId));
  if (!c) return null;
  const enquirer = c.enquirerId === recipientId;
  const notified = enquirer ? conversation.enquirerNotifiedAt : conversation.publisherNotifiedAt;
  const read = enquirer ? conversation.enquirerReadAt : conversation.publisherReadAt;
  const updated = await db
    .update(conversation)
    .set(enquirer ? { enquirerNotifiedAt: now } : { publisherNotifiedAt: now })
    .where(
      and(
        eq(conversation.id, conversationId),
        eq(enquirer ? conversation.enquirerId : conversation.publisherId, recipientId),
        or(isNull(notified), and(sql`${read} is not null`, sql`${notified} < ${read}`)),
      ),
    )
    .returning({ id: conversation.id });
  if (!updated.length) return null;
  const [u] = await db
    .select({ email: user.email, name: user.name })
    .from(user)
    .where(eq(user.id, recipientId));
  return u ?? null;
}

// ---------------------------------------------------------------------------
// Inbox
// ---------------------------------------------------------------------------

export async function listConversations(db: Database, userId: string) {
  const rows = await db
    .select({
      id: conversation.id,
      listingLabel: conversation.listingLabel,
      enquirerId: conversation.enquirerId,
      publisherId: conversation.publisherId,
      enquirerName: enquirerUser.name,
      publisherName: publisherUser.name,
      lastMessageAt: conversation.lastMessageAt,
      enquirerReadAt: conversation.enquirerReadAt,
      publisherReadAt: conversation.publisherReadAt,
    })
    .from(conversation)
    .leftJoin(enquirerUser, eq(enquirerUser.id, conversation.enquirerId))
    .leftJoin(publisherUser, eq(publisherUser.id, conversation.publisherId))
    .where(or(eq(conversation.enquirerId, userId), eq(conversation.publisherId, userId)))
    .orderBy(desc(conversation.lastMessageAt))
    .limit(200);
  if (rows.length === 0) return [];

  const last = await db
    .selectDistinctOn([message.conversationId], {
      conversationId: message.conversationId,
      body: message.body,
      hiddenAt: message.hiddenAt,
      senderId: message.senderId,
    })
    .from(message)
    .where(
      inArray(
        message.conversationId,
        rows.map((r) => r.id),
      ),
    )
    .orderBy(message.conversationId, desc(message.createdAt));
  const lastBy = new Map(last.map((m) => [m.conversationId, m]));

  return rows.map((r) => {
    const mine: Side = r.enquirerId === userId ? "enquirer" : "publisher";
    const readAt = mine === "enquirer" ? r.enquirerReadAt : r.publisherReadAt;
    const otherName = mine === "enquirer" ? r.publisherName : r.enquirerName;
    const m = lastBy.get(r.id);
    return {
      id: r.id,
      listingLabel: r.listingLabel,
      role: mine === "enquirer" ? ("you_enquired" as const) : ("about_your_listing" as const),
      otherName: otherName ? publicName(otherName) : "Deleted account",
      lastMessageAt: r.lastMessageAt,
      unread: !readAt || r.lastMessageAt > readAt,
      preview: !m ? "" : m.hiddenAt ? "Message removed" : m.body.slice(0, 140),
      lastFromMe: m?.senderId === userId,
    };
  });
}

/** Conversations with messages this member hasn't read. */
export async function countUnread(db: Database, userId: string) {
  const [{ n }] = await db
    .select({ n: count() })
    .from(conversation)
    .where(
      or(
        and(
          eq(conversation.enquirerId, userId),
          or(
            isNull(conversation.enquirerReadAt),
            gt(conversation.lastMessageAt, conversation.enquirerReadAt),
          ),
        ),
        and(
          eq(conversation.publisherId, userId),
          or(
            isNull(conversation.publisherReadAt),
            gt(conversation.lastMessageAt, conversation.publisherReadAt),
          ),
        ),
      ),
    );
  return n;
}

/** One conversation for a participant. Marks it as read. */
export async function getConversation(
  db: Database,
  userId: string,
  conversationId: string,
  now = new Date(),
) {
  const p = await loadParticipant(db, userId, conversationId);
  if (!p) return null;
  const { c, side, otherId } = p;

  const [other] = otherId
    ? await db.select({ name: user.name }).from(user).where(eq(user.id, otherId))
    : [];
  const [l] = c.listingId
    ? await db
        .select({
          slug: listing.slug,
          kind: listing.kind,
          status: listing.status,
          expiresAt: listing.expiresAt,
        })
        .from(listing)
        .where(eq(listing.id, c.listingId))
    : [];
  const [blockedByMe] = otherId
    ? await db
        .select({ at: userBlock.createdAt })
        .from(userBlock)
        .where(and(eq(userBlock.blockerId, userId), eq(userBlock.blockedId, otherId)))
    : [];

  const messages = await db
    .select({
      id: message.id,
      senderId: message.senderId,
      body: message.body,
      hiddenAt: message.hiddenAt,
      createdAt: message.createdAt,
    })
    .from(message)
    .where(eq(message.conversationId, c.id))
    .orderBy(message.createdAt)
    .limit(500);

  await db
    .update(conversation)
    .set(side === "enquirer" ? { enquirerReadAt: now } : { publisherReadAt: now })
    .where(eq(conversation.id, c.id));

  return {
    id: c.id,
    side,
    otherId,
    otherName: other ? publicName(other.name) : "Deleted account",
    listingLabel: c.listingLabel,
    listing: l
      ? {
          slug: l.slug,
          path: `${l.kind === "request" ? "/parcels" : "/listings"}/${l.slug}`,
          isRequest: l.kind === "request",
          live: l.status === "published" && l.expiresAt > now,
        }
      : null,
    blockedByMe: Boolean(blockedByMe),
    cannotReply: await replyBlocker(db, userId, otherId, now),
    messages: messages.map((m) => ({
      id: m.id,
      mine: m.senderId === userId,
      body: m.hiddenAt ? null : m.body,
      createdAt: m.createdAt,
    })),
  };
}

// ---------------------------------------------------------------------------
// Blocking and reporting
// ---------------------------------------------------------------------------

/** Blocks the other person in a conversation. Neither of you can message the other. */
export async function blockInConversation(db: Database, userId: string, conversationId: string) {
  const p = await loadParticipant(db, userId, conversationId);
  if (!p?.otherId) return fail("There’s no one to block in this conversation.");
  await db
    .insert(userBlock)
    .values({ blockerId: userId, blockedId: p.otherId })
    .onConflictDoNothing();
  return { ok: true as const };
}

export async function unblockUser(db: Database, userId: string, blockedId: string) {
  await db
    .delete(userBlock)
    .where(and(eq(userBlock.blockerId, userId), eq(userBlock.blockedId, blockedId)));
  return { ok: true as const };
}

export async function listBlocked(db: Database, userId: string) {
  const rows = await db
    .select({ id: user.id, name: user.name, since: userBlock.createdAt })
    .from(userBlock)
    .innerJoin(user, eq(user.id, userBlock.blockedId))
    .where(eq(userBlock.blockerId, userId))
    .orderBy(desc(userBlock.createdAt));
  return rows.map((r) => ({ ...r, name: publicName(r.name) }));
}

const conversationReport = z.object({
  reason: z.enum(Object.keys(REPORT_REASONS) as [ReportReason, ...ReportReason[]], {
    error: "Choose a reason.",
  }),
  details: z.string().trim().max(1000, "Keep it under 1,000 characters.").optional(),
});

/**
 * Reports the other person in a conversation. Staff can then read this
 * conversation (and only conversations someone has reported).
 */
export async function reportConversation(
  db: Database,
  args: {
    userId: string;
    conversationId: string;
    reason: string;
    details?: string;
    reporterHash: string;
    alsoBlock?: boolean;
  },
  now = new Date(),
): Promise<MessagingResult> {
  const parsed = conversationReport.safeParse(args);
  if (!parsed.success) return fail(parsed.error.issues[0].message);
  if (parsed.data.reason === "other" && !parsed.data.details) return fail("Tell us what’s wrong.");
  const p = await loadParticipant(db, args.userId, args.conversationId);
  if (!p) return fail("Conversation not found.");

  const [recent] = await db
    .select({ n: count() })
    .from(report)
    .where(
      and(
        eq(report.reporterHash, args.reporterHash),
        gte(report.createdAt, new Date(now.getTime() - 86_400_000)),
      ),
    );
  if (recent.n >= MAX_REPORTS_PER_DAY) {
    return fail("You’ve sent a lot of reports today. Please try again tomorrow.");
  }

  const [already] = await db
    .select({ id: report.id })
    .from(report)
    .where(
      and(
        eq(report.conversationId, p.c.id),
        eq(report.reporterId, args.userId),
        eq(report.status, "open"),
      ),
    )
    .limit(1);
  if (!already) {
    const [other] = p.otherId
      ? await db.select({ name: user.name }).from(user).where(eq(user.id, p.otherId))
      : [];
    await db.insert(report).values({
      targetType: "user",
      listingId: p.c.listingId,
      targetUserId: p.otherId,
      targetLabel: `${other?.name ?? "Deleted account"} (messages about ${p.c.listingLabel})`,
      reason: parsed.data.reason,
      details: parsed.data.details || null,
      reporterId: args.userId,
      reporterHash: args.reporterHash,
      conversationId: p.c.id,
      createdAt: now,
    });
  }
  if (args.alsoBlock && p.otherId) {
    await db
      .insert(userBlock)
      .values({ blockerId: args.userId, blockedId: p.otherId, createdAt: now })
      .onConflictDoNothing();
  }
  return { ok: true };
}

// ---------------------------------------------------------------------------
// Staff
// ---------------------------------------------------------------------------

/**
 * A reported conversation, for staff handling the report. Only conversations
 * someone has reported can be opened, and every view is audited.
 */
export async function getConversationForStaff(
  db: Database,
  staff: Staff,
  conversationId: string,
  now = new Date(),
) {
  if (!hasPermission(staff.role, "report:review")) return null;
  const reports = await db
    .select({
      id: report.id,
      reason: report.reason,
      details: report.details,
      status: report.status,
      reporterId: report.reporterId,
      createdAt: report.createdAt,
    })
    .from(report)
    .where(eq(report.conversationId, conversationId))
    .orderBy(report.createdAt);
  if (reports.length === 0) return null;

  const [c] = await db
    .select({
      id: conversation.id,
      listingId: conversation.listingId,
      listingLabel: conversation.listingLabel,
      enquirerId: conversation.enquirerId,
      publisherId: conversation.publisherId,
      enquirerName: enquirerUser.name,
      publisherName: publisherUser.name,
      listingSlug: listing.slug,
    })
    .from(conversation)
    .leftJoin(enquirerUser, eq(enquirerUser.id, conversation.enquirerId))
    .leftJoin(publisherUser, eq(publisherUser.id, conversation.publisherId))
    .leftJoin(listing, eq(listing.id, conversation.listingId))
    .where(eq(conversation.id, conversationId));
  if (!c) return null;

  const messages = await db
    .select()
    .from(message)
    .where(eq(message.conversationId, conversationId))
    .orderBy(message.createdAt)
    .limit(1000);

  await audit(
    db,
    staff,
    { action: "conversation.view", targetType: "conversation", targetId: conversationId },
    now,
  );
  const nameOf = (id: string | null) =>
    id === c.enquirerId
      ? `${c.enquirerName ?? "Deleted account"} (enquirer)`
      : id === c.publisherId
        ? `${c.publisherName ?? "Deleted account"} (traveller)`
        : "Deleted account";
  return {
    ...c,
    reports,
    messages: messages.map((m) => ({
      id: m.id,
      senderId: m.senderId,
      sender: nameOf(m.senderId),
      body: m.body,
      hiddenAt: m.hiddenAt,
      createdAt: m.createdAt,
    })),
  };
}

/** Hides (or shows again) one message. The text is kept for the record. */
export async function setMessageHidden(
  db: Database,
  staff: Staff,
  messageId: string,
  hidden: boolean,
  reasonRaw: string,
  now = new Date(),
): Promise<MessagingResult> {
  if (!hasPermission(staff.role, "report:review"))
    return fail("You don’t have permission to do that.");
  const reason = reasonRaw.trim();
  if (reason.length < 3) return fail("Give a short reason (it’s kept in the audit log).");
  const [m] = await db
    .select({ id: message.id, conversationId: message.conversationId })
    .from(message)
    .where(eq(message.id, messageId));
  if (!m) return fail("Message not found.");
  const [reported] = await db
    .select({ id: report.id })
    .from(report)
    .where(eq(report.conversationId, m.conversationId))
    .limit(1);
  if (!reported) return fail("Only messages in reported conversations can be moderated.");

  await db.transaction(async (tx) => {
    await tx
      .update(message)
      .set(hidden ? { hiddenAt: now, hiddenById: staff.id } : { hiddenAt: null, hiddenById: null })
      .where(eq(message.id, messageId));
    await audit(
      tx,
      staff,
      {
        action: hidden ? "message.hide" : "message.unhide",
        targetType: "message",
        targetId: messageId,
        reason: reason.slice(0, 500),
        details: { conversationId: m.conversationId },
      },
      now,
    );
  });
  return { ok: true };
}
