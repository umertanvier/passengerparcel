"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { getDb } from "@/db";
import { getStaff } from "@/server/admin/guard";
import {
  confirmHelpEntry,
  deleteHelpEntry,
  resolveHelpFeedback,
  saveEmergencyNumber,
  saveHelpArticle,
  saveHelpLink,
  unpublishHelpEntry,
  type HelpEntryKind,
} from "@/server/help/service";
import type { EmergencyService } from "@/lib/help";
import type { StaffActionResult } from "../actions";

export type SaveResult =
  | { ok: true; id: string; published: boolean; message: string }
  | { ok: false; formError?: string; fieldErrors?: Record<string, string> };

const notStaff = {
  ok: false,
  formError: "Your session has ended or you no longer have access.",
} as const;
const text = (fd: FormData, key: string) => String(fd.get(key) ?? "");
const checked = (fd: FormData) => fd.get("checked") === "on";
const KINDS: HelpEntryKind[] = ["number", "link", "article"];

function saved(
  res: { ok: true; data: { id: string; published: boolean } } | { ok: false },
  what: string,
): SaveResult {
  if (!res.ok) return res as SaveResult;
  refresh();
  return {
    ...res.data,
    ok: true,
    message: res.data.published
      ? `${what} saved and published.`
      : `${what} saved as a draft. Visitors can’t see it yet.`,
  };
}

export async function saveNumberAction(id: string | null, fd: FormData): Promise<SaveResult> {
  const staff = await getStaff();
  if (!staff) return notStaff;
  const res = await saveEmergencyNumber(getDb(), staff, {
    id: id ?? undefined,
    countryCode: text(fd, "countryCode"),
    number: text(fd, "number"),
    services: fd.getAll("services").map(String) as EmergencyService[],
    label: text(fd, "label"),
    notes: text(fd, "notes"),
    sourceName: text(fd, "sourceName"),
    sourceUrl: text(fd, "sourceUrl"),
    sortOrder: text(fd, "sortOrder") || "0",
    checked: checked(fd),
  });
  return saved(res, "Number");
}

export async function saveLinkAction(id: string | null, fd: FormData): Promise<SaveResult> {
  const staff = await getStaff();
  if (!staff) return notStaff;
  const res = await saveHelpLink(getDb(), staff, {
    id: id ?? undefined,
    countryCode: text(fd, "countryCode"),
    category: text(fd, "category") as never,
    title: text(fd, "title"),
    url: text(fd, "url"),
    description: text(fd, "description"),
    sortOrder: text(fd, "sortOrder") || "0",
    checked: checked(fd),
  });
  return saved(res, "Link");
}

export async function saveArticleAction(id: string | null, fd: FormData): Promise<SaveResult> {
  const staff = await getStaff();
  if (!staff) return notStaff;
  const res = await saveHelpArticle(getDb(), staff, {
    id: id ?? undefined,
    slug: text(fd, "slug"),
    title: text(fd, "title"),
    summary: text(fd, "summary"),
    body: text(fd, "body"),
    sortOrder: text(fd, "sortOrder") || "0",
    checked: checked(fd),
  });
  return saved(res, "Article");
}

function done(res: { ok: boolean }, message: string): StaffActionResult {
  if (!res.ok) return res as unknown as StaffActionResult;
  refresh();
  return { ok: true, message };
}

export async function confirmEntryAction(
  kind: HelpEntryKind,
  id: string,
  fd: FormData,
): Promise<StaffActionResult> {
  const staff = await getStaff();
  if (!staff) return notStaff;
  if (!KINDS.includes(kind)) return { ok: false, formError: "Unknown entry." };
  if (fd.get("checked") !== "on") {
    return {
      ok: false,
      fieldErrors: { checked: "Tick the box to confirm you’ve checked the official source." },
    };
  }
  return done(
    await confirmHelpEntry(getDb(), staff, kind, String(id)),
    "Checked and published. The review date is now today.",
  );
}

export async function unpublishEntryAction(
  kind: HelpEntryKind,
  id: string,
  fd: FormData,
): Promise<StaffActionResult> {
  const staff = await getStaff();
  if (!staff) return notStaff;
  if (!KINDS.includes(kind)) return { ok: false, formError: "Unknown entry." };
  return done(
    await unpublishHelpEntry(getDb(), staff, kind, String(id), text(fd, "reason")),
    "Unpublished. Visitors can no longer see it.",
  );
}

export async function deleteEntryAction(
  kind: HelpEntryKind,
  id: string,
  fd: FormData,
): Promise<StaffActionResult> {
  const staff = await getStaff();
  if (!staff) return notStaff;
  if (!KINDS.includes(kind)) return { ok: false, formError: "Unknown entry." };
  const res = await deleteHelpEntry(getDb(), staff, kind, String(id), text(fd, "reason"));
  // An article's own editor page no longer exists once it's deleted.
  if (res.ok && kind === "article") redirect("/admin/help#articles");
  return done(res, "Deleted.");
}

export async function resolveFeedbackAction(
  id: string,
  outcome: "actioned" | "dismissed",
  fd: FormData,
): Promise<StaffActionResult> {
  const staff = await getStaff();
  if (!staff) return notStaff;
  if (outcome !== "actioned" && outcome !== "dismissed") {
    return { ok: false, formError: "Unknown outcome." };
  }
  return done(
    await resolveHelpFeedback(getDb(), staff, String(id), outcome, text(fd, "reason")),
    outcome === "actioned" ? "Marked as fixed." : "Dismissed.",
  );
}
