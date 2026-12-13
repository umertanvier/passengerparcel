/**
 * Customer support rules shared by the public form, the customer's tickets,
 * the admin desk and the server. Pure functions only, so they're easy to test.
 */

export const SUPPORT_STATUSES = ["open", "in_progress", "awaiting_customer", "resolved"] as const;
export type SupportStatus = (typeof SUPPORT_STATUSES)[number];

export const STATUS_LABELS: Record<SupportStatus, string> = {
  open: "Open",
  in_progress: "In Progress",
  awaiting_customer: "Awaiting Customer Response",
  resolved: "Resolved",
};

/** The same statuses, explained from the customer's side. */
export const CUSTOMER_STATUS_HINT: Record<SupportStatus, string> = {
  open: "We’ve received this. Someone from our team will read it.",
  in_progress: "Our team is looking into this.",
  awaiting_customer: "We’ve replied. If we asked you something, answer below so we can continue.",
  resolved: "We’ve marked this as resolved. Still need help? Reply below and it will reopen.",
};

export const SUPPORT_PRIORITIES = ["low", "normal", "high", "urgent"] as const;
export type SupportPriority = (typeof SUPPORT_PRIORITIES)[number];

export const PRIORITY_LABELS: Record<SupportPriority, string> = {
  low: "Low",
  normal: "Normal",
  high: "High",
  urgent: "Urgent",
};

type Category = {
  id: string;
  label: string;
  description: string;
  /** Starting priority. Staff can change it. */
  priority: SupportPriority;
};

export const SUPPORT_CATEGORIES = [
  {
    id: "question",
    label: "General question",
    description: "How something works, or where to find it",
    priority: "normal",
  },
  {
    id: "account",
    label: "Account and sign-in",
    description: "Access, email, password or a suspension",
    priority: "normal",
  },
  {
    id: "listing",
    label: "My listing",
    description: "Publishing, reviews, edits or removal",
    priority: "normal",
  },
  {
    id: "payment",
    label: "Fees and payments",
    description: "Listing fees, refunds and receipts",
    priority: "high",
  },
  {
    id: "report",
    label: "Report a person or listing",
    description: "Scams, prohibited goods, abuse or false details",
    priority: "high",
  },
  {
    id: "complaint",
    label: "Make a complaint",
    description: "Something we should have done better",
    priority: "high",
  },
  {
    id: "technical",
    label: "Something isn’t working",
    description: "Errors, broken pages or display problems",
    priority: "normal",
  },
  {
    id: "travel_help",
    label: "Correct our information",
    description: "A wrong number, link or old guidance",
    priority: "high",
  },
  {
    id: "privacy",
    label: "Privacy and my data",
    description: "Access, correction or deletion requests",
    priority: "high",
  },
] as const satisfies readonly Category[];

export type SupportCategory = (typeof SUPPORT_CATEGORIES)[number]["id"];
export const SUPPORT_CATEGORY_IDS = SUPPORT_CATEGORIES.map((c) => c.id) as [
  SupportCategory,
  ...SupportCategory[],
];

export function isSupportCategory(value: unknown): value is SupportCategory {
  return SUPPORT_CATEGORY_IDS.includes(value as SupportCategory);
}

export function categoryLabel(id: string) {
  return SUPPORT_CATEGORIES.find((c) => c.id === id)?.label ?? "Other";
}

export const SUPPORT_LIMITS = {
  subjectMax: 120,
  messageMin: 10,
  messageMax: 5000,
  files: 3,
  /** For all files in one message together. Hosting refuses requests over 4.5 MB. */
  totalBytes: 4_000_000,
  ticketsPerDay: 5,
  guestTicketsPerDay: 3,
  messagesPerHour: 20,
} as const;

export const ATTACHMENT_ACCEPT = "image/png,image/jpeg,image/webp,application/pdf";
export const ATTACHMENT_HINT = "PNG, JPG, WebP or PDF. Up to 3 files, 4 MB in total.";

/** What a file really is, from its first bytes. Null if it isn't a type we accept. */
export function sniffAttachmentType(bytes: Uint8Array): string | null {
  const at = (offset: number, sig: number[]) => sig.every((b, i) => bytes[offset + i] === b);
  if (at(0, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return "image/png";
  if (at(0, [0xff, 0xd8, 0xff])) return "image/jpeg";
  if (at(0, [0x52, 0x49, 0x46, 0x46]) && at(8, [0x57, 0x45, 0x42, 0x50])) return "image/webp";
  if (at(0, [0x25, 0x50, 0x44, 0x46, 0x2d])) return "application/pdf";
  return null;
}

const EXTENSIONS: Record<string, string> = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/webp": "webp",
  "application/pdf": "pdf",
};

/**
 * A harmless file name whose extension matches what the file really is:
 * "../../invoice.html" that is a PDF becomes "invoice.pdf".
 */
export function safeFileName(raw: string, contentType: string) {
  const base = (raw.split(/[\\/]/).pop() ?? "")
    .replace(/\.[^.]*$/, "")
    .normalize("NFKC")
    .replace(/[^\p{L}\p{N} ._-]/gu, "")
    .replace(/\s+/g, " ")
    .replace(/^[. ]+|[. ]+$/g, "")
    .slice(0, 80);
  return `${base || "file"}.${EXTENSIONS[contentType] ?? "bin"}`;
}

export function formatBytes(n: number) {
  if (n < 1_000) return `${n} B`;
  if (n < 1_000_000) return `${Math.round(n / 1_000)} KB`;
  return `${(n / 1_000_000).toFixed(1)} MB`;
}
