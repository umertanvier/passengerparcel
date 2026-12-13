"use server";

import { refresh } from "next/cache";
import { after } from "next/server";
import { getDb } from "@/db";
import { getStaff } from "@/server/admin/guard";
import { notifyStaffReply } from "@/server/support/notify";
import {
  addNote,
  replyAsStaff,
  setTicketPriority,
  setTicketStatus,
  type SupportResult,
} from "@/server/support/service";

const notStaff = {
  ok: false,
  error: "Your session has ended or you no longer have access.",
} as const;

function done(res: SupportResult): SupportResult {
  if (res.ok) refresh();
  return res.ok ? { ok: true } : res;
}

export async function staffReplyAction(
  ticketId: string,
  body: string,
  nextStatus: string,
): Promise<SupportResult> {
  const staff = await getStaff();
  if (!staff) return notStaff;
  const res = await replyAsStaff(
    getDb(),
    staff,
    String(ticketId),
    String(body),
    String(nextStatus),
  );
  if (res.ok) after(() => notifyStaffReply(res.notice));
  return done(res);
}

export async function staffNoteAction(ticketId: string, body: string): Promise<SupportResult> {
  const staff = await getStaff();
  if (!staff) return notStaff;
  return done(await addNote(getDb(), staff, String(ticketId), String(body)));
}

export async function ticketStatusAction(ticketId: string, status: string): Promise<SupportResult> {
  const staff = await getStaff();
  if (!staff) return notStaff;
  return done(await setTicketStatus(getDb(), staff, String(ticketId), String(status)));
}

export async function ticketPriorityAction(
  ticketId: string,
  priority: string,
): Promise<SupportResult> {
  const staff = await getStaff();
  if (!staff) return notStaff;
  return done(await setTicketPriority(getDb(), staff, String(ticketId), String(priority)));
}
