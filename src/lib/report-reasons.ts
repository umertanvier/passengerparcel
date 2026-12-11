/** Reasons offered when reporting a conversation (a subset of the moderation reasons). */
export const REPORT_REASON_LABELS = {
  scam_or_fraud: "Scam, fraud or asking for money up front",
  harassment_or_offensive: "Harassment or offensive messages",
  prohibited_items: "Asking to carry prohibited or dangerous items",
  contact_misuse: "Spam or misuse of contact details",
  other: "Something else",
} as const;
