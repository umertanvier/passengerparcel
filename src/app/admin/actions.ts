"use server";

import { after } from "next/server";
import { refresh } from "next/cache";
import { getDb } from "@/db";
import { getStaff } from "@/server/admin/guard";
import { notifyListingRemoved, notifyReviewDecision } from "@/server/admin/notify";
import {
  listCurrencies,
  setCountryEnabled,
  setRouteRule,
  updateExchangeRate,
  updateFeeSettings,
  updateLaunchTrial,
} from "@/server/admin/settings";
import { toMinorUnits } from "@/lib/listing-rules";
import {
  adminListingAction,
  approveListing,
  createRiskRule,
  deleteRiskRule,
  rejectListing,
  resolveReport,
  setRiskRuleEnabled,
  setUserRole,
  suspendUser,
  unsuspendUser,
  type AdminListingAction,
} from "@/server/moderation/service";
import { getPaymentProvider } from "@/server/payments";
import { setMessageHidden } from "@/server/messaging/service";
import type { FeeRule } from "@/lib/fees";

export type StaffActionResult =
  | { ok: true; message?: string; warning?: boolean }
  | { ok: false; formError?: string; fieldErrors?: Record<string, string> };

const notStaff = {
  ok: false,
  formError: "Your session has ended or you no longer have access.",
} as const;
const text = (fd: FormData, key: string) => String(fd.get(key) ?? "");

function done<T extends { ok: boolean }>(
  res: T,
  message?: string,
  warning = false,
): StaffActionResult {
  if (!res.ok) return res as unknown as StaffActionResult;
  refresh();
  return { ok: true, message, warning };
}

// --- Listings ---------------------------------------------------------------

export async function approveListingAction(
  listingId: string,
  fd: FormData,
): Promise<StaffActionResult> {
  const staff = await getStaff();
  if (!staff) return notStaff;
  const res = await approveListing(getDb(), staff, String(listingId), text(fd, "reason"));
  if (res.ok) after(() => notifyReviewDecision({ approved: true, ...res.data }));
  return done(res, "Approved. The listing is live and the publisher has been emailed.");
}

export async function rejectListingAction(
  listingId: string,
  fd: FormData,
): Promise<StaffActionResult> {
  const staff = await getStaff();
  if (!staff) return notStaff;
  // May be null (e.g. free launch period without PayPal keys). A fee that
  // can't be refunded is then flagged on the Revenue page instead.
  const provider = getPaymentProvider();
  const reason = text(fd, "reason");
  const res = await rejectListing({ db: getDb(), provider }, staff, String(listingId), reason);
  if (!res.ok) return res;
  after(() => notifyReviewDecision({ approved: false, reason: reason.trim(), ...res.data }));
  const { refunded, failed } = res.data;
  return done(
    res,
    failed.length
      ? `Rejected. The refund of ${failed.join(" + ")} failed: it’s flagged on the Revenue page to refund by hand.`
      : refunded.length
        ? `Rejected and refunded ${refunded.join(" + ")}. The publisher has been emailed.`
        : "Rejected. The publisher has been emailed.",
    failed.length > 0,
  );
}

export async function listingAction(
  listingId: string,
  action: AdminListingAction,
  fd: FormData,
): Promise<StaffActionResult> {
  const staff = await getStaff();
  if (!staff) return notStaff;
  if (!["hold", "remove", "restore"].includes(action))
    return { ok: false, formError: "Unknown action." };
  const reason = text(fd, "reason");
  const res = await adminListingAction(getDb(), staff, String(listingId), action, reason);
  if (res.ok && action === "remove") {
    after(() =>
      notifyListingRemoved({
        label: res.data.label,
        publisherEmail: res.data.publisherEmail,
        kind: res.data.kind,
        reason: reason.trim(),
      }),
    );
  }
  return done(
    res,
    action === "hold"
      ? "Held for review."
      : action === "remove"
        ? "Removed. The publisher has been emailed."
        : "Restored.",
  );
}

// --- Reports ----------------------------------------------------------------

export async function resolveReportAction(
  reportId: string,
  outcome: "actioned" | "dismissed",
  fd: FormData,
): Promise<StaffActionResult> {
  const staff = await getStaff();
  if (!staff) return notStaff;
  if (outcome !== "actioned" && outcome !== "dismissed")
    return { ok: false, formError: "Unknown outcome." };
  const res = await resolveReport(getDb(), staff, String(reportId), outcome, text(fd, "reason"));
  return done(res, outcome === "actioned" ? "Marked as actioned." : "Dismissed.");
}

// --- Users ------------------------------------------------------------------

export async function suspendUserAction(userId: string, fd: FormData): Promise<StaffActionResult> {
  const staff = await getStaff();
  if (!staff) return notStaff;
  const days = text(fd, "days");
  const res = await suspendUser(getDb(), staff, String(userId), {
    reason: text(fd, "reason"),
    days: days === "" ? null : Number(days),
  });
  return done(res, "Suspended. They’ve been signed out and their listings are hidden.");
}

export async function unsuspendUserAction(
  userId: string,
  fd: FormData,
): Promise<StaffActionResult> {
  const staff = await getStaff();
  if (!staff) return notStaff;
  return done(
    await unsuspendUser(getDb(), staff, String(userId), text(fd, "reason")),
    "Suspension lifted.",
  );
}

export async function setRoleAction(userId: string, fd: FormData): Promise<StaffActionResult> {
  const staff = await getStaff();
  if (!staff) return notStaff;
  return done(
    await setUserRole(getDb(), staff, String(userId), text(fd, "role"), text(fd, "reason")),
    "Role changed. They’ve been signed out so it applies straight away.",
  );
}

// --- Settings ---------------------------------------------------------------

export async function createRiskRuleAction(fd: FormData): Promise<StaffActionResult> {
  const staff = await getStaff();
  if (!staff) return notStaff;
  return done(
    await createRiskRule(getDb(), staff, {
      kind: text(fd, "kind"),
      value: text(fd, "value"),
      note: text(fd, "note"),
    }),
    "Rule added. It applies to listings paid from now on.",
  );
}

export async function setRiskRuleEnabledAction(
  ruleId: string,
  enabled: boolean,
): Promise<StaffActionResult> {
  const staff = await getStaff();
  if (!staff) return notStaff;
  return done(await setRiskRuleEnabled(getDb(), staff, String(ruleId), Boolean(enabled)));
}

export async function deleteRiskRuleAction(ruleId: string): Promise<StaffActionResult> {
  const staff = await getStaff();
  if (!staff) return notStaff;
  return done(await deleteRiskRule(getDb(), staff, String(ruleId)), "Rule deleted.");
}

export async function setCountryAction(
  code: string,
  enabled: boolean,
  fd: FormData,
): Promise<StaffActionResult> {
  const staff = await getStaff();
  if (!staff) return notStaff;
  const res = await setCountryEnabled(getDb(), staff, {
    // Bound for a specific country, or picked in the form.
    code: String(code) || text(fd, "code"),
    enabled: Boolean(enabled),
    note: text(fd, "reason"),
  });
  if (!res.ok) return res;
  const live = res.data.liveListings;
  return done(
    res,
    enabled
      ? "Country enabled for new listings."
      : live
        ? `Country disabled for new listings. ${live} live listing${live === 1 ? "" : "s"} on its routes stay up: remove them from Listings if they must come down.`
        : "Country disabled for new listings.",
  );
}

export async function setRouteAction(fd: FormData): Promise<StaffActionResult> {
  const staff = await getStaff();
  if (!staff) return notStaff;
  const status = text(fd, "status");
  if (status !== "enabled" && status !== "disabled" && status !== "clear") {
    return { ok: false, formError: "Choose what to do with the route." };
  }
  return done(
    await setRouteRule(getDb(), staff, {
      origin: text(fd, "origin"),
      destination: text(fd, "destination"),
      status,
      note: text(fd, "reason"),
    }),
    "Route rule saved.",
  );
}

/**
 * Fee form: percent (e.g. "2.5") and, per currency, min and max in major
 * units (fields "min:USD", "max:USD"). Leaving both empty removes a currency.
 */
export async function updateFeesAction(fd: FormData): Promise<StaffActionResult> {
  const staff = await getStaff();
  if (!staff) return notStaff;
  const percent = Number(text(fd, "percent"));
  if (
    !Number.isFinite(percent) ||
    percent < 0 ||
    percent > 50 ||
    !/^\d+(\.\d{1,2})?$/.test(text(fd, "percent").trim())
  ) {
    return {
      ok: false,
      fieldErrors: { percent: "Enter a percentage between 0 and 50, e.g. 2 or 2.5." },
    };
  }
  const rules: Record<string, FeeRule> = {};
  const fieldErrors: Record<string, string> = {};
  const minorUnits = new Map(
    (await listCurrencies(getDb())).map((c) => [c.code.trim(), c.minorUnits]),
  );
  for (const [code, units] of minorUnits) {
    const minRaw = text(fd, `min:${code}`).trim();
    const maxRaw = text(fd, `max:${code}`).trim();
    if (!minRaw && !maxRaw) continue;
    const minMinor = toMinorUnits(minRaw, units);
    const maxMinor = toMinorUnits(maxRaw, units);
    if (minMinor === null || maxMinor === null) {
      fieldErrors[`min:${code}`] = `${code}: enter both amounts, e.g. 2.00 and 25.00.`;
      continue;
    }
    rules[code] = { minMinor, maxMinor };
  }
  if (Object.keys(fieldErrors).length) return { ok: false, fieldErrors };
  const res = await updateFeeSettings(getDb(), staff, {
    percentBp: Math.round(percent * 100),
    currencyRules: rules,
    note: text(fd, "reason"),
  });
  return done(
    res,
    res.ok ? `Saved as fee version ${res.data.version}. New checkouts use it now.` : undefined,
  );
}

export async function updateTrialAction(fd: FormData): Promise<StaffActionResult> {
  const staff = await getStaff();
  if (!staff) return notStaff;
  const res = await updateLaunchTrial(getDb(), staff, {
    enabled: fd.get("enabled") === "on",
    startDate: text(fd, "startDate"),
    endDate: text(fd, "endDate") || null,
    timeZone: text(fd, "timeZone"),
    note: text(fd, "reason"),
  });
  return done(res, "Trial dates saved. They apply now.");
}

export async function updateRateAction(fd: FormData): Promise<StaffActionResult> {
  const staff = await getStaff();
  if (!staff) return notStaff;
  const res = await updateExchangeRate(getDb(), staff, {
    usdToCad: text(fd, "usdToCad"),
    source: text(fd, "source"),
    asOf: text(fd, "asOf"),
    note: text(fd, "reason"),
  });
  return done(res, "Exchange rate saved.");
}

// --- Messages ---------------------------------------------------------------

/** Hides a message in a reported conversation (or shows it again). */
export async function setMessageHiddenAction(
  messageId: string,
  hidden: boolean,
  fd: FormData,
): Promise<StaffActionResult> {
  const staff = await getStaff();
  if (!staff) return notStaff;
  const res = await setMessageHidden(
    getDb(),
    staff,
    String(messageId),
    Boolean(hidden),
    text(fd, "reason"),
  );
  if (!res.ok) return { ok: false, formError: res.error };
  return done(res, hidden ? "Message hidden from both members." : "Message shown again.");
}
