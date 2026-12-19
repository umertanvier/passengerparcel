import { sql } from "drizzle-orm";
import {
  bigint,
  boolean,
  char,
  check,
  customType,
  date,
  index,
  integer,
  jsonb,
  numeric,
  pgEnum,
  pgTable,
  primaryKey,
  real,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { user } from "./auth-schema";

export * from "./auth-schema";

/**
 * Database schema (see PLAN.md §4).
 * - All timestamps are UTC `timestamptz` (spec §13.4).
 * - Countries use ISO 3166-1 alpha-2 codes, currencies ISO 4217 codes.
 * - Money is stored as integer minor units (e.g. cents) to avoid rounding errors.
 */

const createdAt = () => timestamp("created_at", { withTimezone: true }).notNull().defaultNow();
const updatedAt = () =>
  timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date());

export const platformSetting = pgTable("platform_setting", {
  key: text("key").primaryKey(),
  value: jsonb("value").notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

// ---------------------------------------------------------------------------
// Reference data
// ---------------------------------------------------------------------------

export const country = pgTable("country", {
  code: char("code", { length: 2 }).primaryKey(),
  name: text("name").notNull(),
  /**
   * Listings may only use countries enabled after compliance review
   * (spec §12.2). Every country starts disabled.
   */
  listingsEnabled: boolean("listings_enabled").notNull().default(false),
  /** Internal record of the review that enabled/disabled this country. */
  reviewedAt: timestamp("reviewed_at", { withTimezone: true }),
  reviewedBy: text("reviewed_by"),
  reviewNote: text("review_note"),
  updatedAt: updatedAt(),
});

export const currency = pgTable("currency", {
  code: char("code", { length: 3 }).primaryKey(),
  name: text("name").notNull(),
  /** Decimal places used by the currency (USD 2, JPY 0, KWD 3). */
  minorUnits: integer("minor_units").notNull(),
  enabled: boolean("enabled").notNull().default(true),
});

export const city = pgTable(
  "city",
  {
    /** GeoNames ID. */
    id: integer("id").primaryKey(),
    countryCode: char("country_code", { length: 2 })
      .notNull()
      .references(() => country.code),
    name: text("name").notNull(),
    asciiName: text("ascii_name").notNull(),
    population: integer("population").notNull().default(0),
    latitude: real("latitude"),
    longitude: real("longitude"),
  },
  (t) => [
    index("city_country_population_idx").on(t.countryCode, t.population),
    index("city_ascii_name_lower_idx").on(sql`lower(${t.asciiName})`),
  ],
);

export const routeRuleStatus = pgEnum("route_rule_status", ["enabled", "disabled"]);

/**
 * Exceptions to the country-level switch for a specific origin → destination
 * pair, e.g. disabling one route between two otherwise-enabled countries.
 */
export const routeRule = pgTable(
  "route_rule",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    originCountry: char("origin_country", { length: 2 })
      .notNull()
      .references(() => country.code),
    destinationCountry: char("destination_country", { length: 2 })
      .notNull()
      .references(() => country.code),
    status: routeRuleStatus("status").notNull(),
    reviewNote: text("review_note"),
    reviewedAt: timestamp("reviewed_at", { withTimezone: true }).notNull().defaultNow(),
    reviewedBy: text("reviewed_by"),
  },
  (t) => [uniqueIndex("route_rule_pair_idx").on(t.originCountry, t.destinationCountry)],
);

// ---------------------------------------------------------------------------
// Listings
// ---------------------------------------------------------------------------

export const listingStatus = pgEnum("listing_status", [
  "draft",
  "pending_payment",
  "pending_moderation",
  "published",
  "paused",
  "expired",
  "removed_by_publisher",
  "removed_by_admin",
  "payment_failed",
]);

/**
 * "space": a traveller offering spare luggage space (the original listing).
 * "request": someone who needs a parcel carried. Requests are always free.
 */
export const listingKind = pgEnum("listing_kind", ["space", "request"]);

export const listing = pgTable(
  "listing",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    slug: text("slug").notNull().unique(),
    kind: listingKind("kind").notNull().default("space"),
    publisherId: text("publisher_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),

    originCountry: char("origin_country", { length: 2 })
      .notNull()
      .references(() => country.code),
    originCityId: integer("origin_city_id")
      .notNull()
      .references(() => city.id),
    destinationCountry: char("destination_country", { length: 2 })
      .notNull()
      .references(() => country.code),
    destinationCityId: integer("destination_city_id")
      .notNull()
      .references(() => city.id),

    /** Calendar date of departure, in the origin's local time. Luggage space only. */
    departureDate: date("departure_date"),
    /** Optional local departure time, "HH:MM". */
    departureTime: text("departure_time"),
    arrivalDate: date("arrival_date"),
    /** Last calendar date the traveller accepts enquiries (≤ departure date). Luggage space only. */
    enquiryDeadline: date("enquiry_deadline"),

    /** Space offered, or for a parcel request its approximate weight. */
    capacityKg: numeric("capacity_kg", { precision: 6, scale: 1, mode: "number" }).notNull(),
    /** Asking price per kg in minor units of `currencyCode` (e.g. cents). Luggage space only. */
    pricePerKgMinor: bigint("price_per_kg_minor", { mode: "number" }),
    currencyCode: char("currency_code", { length: 3 })
      .notNull()
      .references(() => currency.code),

    /** Parcel request: a short name for what's being sent, e.g. "Clothing". */
    itemName: text("item_name"),
    /** Parcel request: the date the sender needs it there by. */
    neededByDate: date("needed_by_date"),
    /** Parcel request: optional budget for the whole parcel, in minor units of `currencyCode`. */
    budgetMinor: bigint("budget_minor", { mode: "number" }),
    /** Parcel request: when the sender accepted the contents declarations, and which wording. */
    contentsDeclaredAt: timestamp("contents_declared_at", { withTimezone: true }),
    contentsDeclarationVersion: text("contents_declaration_version"),

    airlineName: text("airline_name"),
    description: text("description"),
    routeNotes: text("route_notes"),
    /**
     * AES-256-GCM encrypted phone number the owner chose NOT to display. Kept
     * here, not in listing_contact, so code that reads public contacts can't
     * return it. Only the owner's edit form reads it.
     */
    privatePhoneEncrypted: text("private_phone_encrypted"),

    status: listingStatus("status").notNull().default("draft"),
    termsAcceptedAt: timestamp("terms_accepted_at", { withTimezone: true }).notNull(),
    termsVersion: text("terms_version").notNull(),

    publishedAt: timestamp("published_at", { withTimezone: true }),
    /** When the listing stops being shown (after the departure date has ended everywhere). */
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    /** Sample data, only allowed outside production; always labelled in the UI. */
    isDemo: boolean("is_demo").notNull().default(false),
    /** Risk rules this listing matched when paid (M7). Non-empty = held for review. */
    riskFlags: text("risk_flags")
      .array()
      .notNull()
      .default(sql`'{}'::text[]`),
    /** When saved-search alerts were matched against this listing (M6). Null = not yet. */
    alertsProcessedAt: timestamp("alerts_processed_at", { withTimezone: true }),

    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    index("listing_publisher_idx").on(t.publisherId),
    index("listing_status_departure_idx").on(t.status, t.departureDate),
    index("listing_route_idx").on(t.originCountry, t.destinationCountry),
    index("listing_kind_status_idx").on(t.kind, t.status, t.expiresAt),
    // Each kind always has its own fields; luggage space keeps everything it had.
    check(
      "listing_kind_fields_check",
      sql`(${t.kind} = 'space'
        AND ${t.departureDate} IS NOT NULL AND ${t.enquiryDeadline} IS NOT NULL
        AND ${t.pricePerKgMinor} IS NOT NULL
        AND ${t.itemName} IS NULL AND ${t.neededByDate} IS NULL AND ${t.budgetMinor} IS NULL)
      OR (${t.kind} = 'request'
        AND ${t.itemName} IS NOT NULL AND ${t.neededByDate} IS NOT NULL
        AND ${t.description} IS NOT NULL
        AND ${t.contentsDeclaredAt} IS NOT NULL AND ${t.contentsDeclarationVersion} IS NOT NULL
        AND ${t.departureDate} IS NULL AND ${t.pricePerKgMinor} IS NULL)`,
    ),
  ],
);

/** "whatsapp" is no longer used (a number is now just "phone"), but Postgres can't drop an enum value. */
export const contactMethod = pgEnum("contact_method", ["whatsapp", "email", "phone", "messaging"]);

/**
 * Contact details are stored apart from the public listing, encrypted at
 * rest, and only exist for methods the publisher chose to show (spec §4.4,
 * §12.5). A phone number kept hidden is in listing.privatePhoneEncrypted.
 */
export const listingContact = pgTable(
  "listing_contact",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    listingId: uuid("listing_id")
      .notNull()
      .references(() => listing.id, { onDelete: "cascade" }),
    method: contactMethod("method").notNull(),
    /** AES-256-GCM encrypted phone number or email. Null for website messaging. */
    valueEncrypted: text("value_encrypted"),
    /** No longer used: numbers aren't verified. Dropped in a later migration. */
    verifiedAt: timestamp("verified_at", { withTimezone: true }),
    consentedAt: timestamp("consented_at", { withTimezone: true }).notNull(),
    consentVersion: text("consent_version").notNull(),
  },
  (t) => [uniqueIndex("listing_contact_method_idx").on(t.listingId, t.method)],
);

/** Audit trail of every listing status change (publisher, admin or system). */
export const listingEvent = pgTable(
  "listing_event",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    listingId: uuid("listing_id")
      .notNull()
      .references(() => listing.id, { onDelete: "cascade" }),
    actorId: text("actor_id"),
    actorType: text("actor_type").notNull(), // "publisher" | "admin" | "system"
    fromStatus: listingStatus("from_status"),
    toStatus: listingStatus("to_status").notNull(),
    reason: text("reason"),
    createdAt: createdAt(),
  },
  (t) => [index("listing_event_listing_idx").on(t.listingId)],
);

// ---------------------------------------------------------------------------
// Search analytics and contact reveals (no personal data stored)
// ---------------------------------------------------------------------------

/**
 * One row per search results view (first page only). `sessionHash` is a
 * one-way hash with a daily-rotating salt, so visitors can't be tracked
 * across days. Used for demand analytics and zero-result routes (M7).
 */
export const searchEvent = pgTable(
  "search_event",
  {
    id: uuid("id").primaryKey(),
    originText: text("origin_text"),
    destinationText: text("destination_text"),
    /** Resolved when the text names a single country, e.g. "Karachi, Pakistan" → PK. */
    originCountry: char("origin_country", { length: 2 }),
    destinationCountry: char("destination_country", { length: 2 }),
    filters: jsonb("filters").notNull(),
    resultCount: integer("result_count").notNull(),
    sessionHash: text("session_hash").notNull(),
    createdAt: createdAt(),
  },
  (t) => [
    index("search_event_created_idx").on(t.createdAt),
    index("search_event_route_idx").on(t.originCountry, t.destinationCountry),
  ],
);

/** A listing opened from search results, for click-through rate. */
export const searchClick = pgTable(
  "search_click",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    searchEventId: uuid("search_event_id")
      .notNull()
      .references(() => searchEvent.id, { onDelete: "cascade" }),
    listingId: uuid("listing_id")
      .notNull()
      .references(() => listing.id, { onDelete: "cascade" }),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex("search_click_unique_idx").on(t.searchEventId, t.listingId)],
);

/** Each time someone reveals a listing's contact details. Used to rate-limit scraping. */
export const contactRevealEvent = pgTable(
  "contact_reveal_event",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    listingId: uuid("listing_id")
      .notNull()
      .references(() => listing.id, { onDelete: "cascade" }),
    viewerHash: text("viewer_hash").notNull(),
    createdAt: createdAt(),
  },
  (t) => [
    index("contact_reveal_viewer_idx").on(t.viewerHash, t.createdAt),
    index("contact_reveal_listing_idx").on(t.listingId),
  ],
);

// ---------------------------------------------------------------------------
// Fees and payments (M5)
// ---------------------------------------------------------------------------

/**
 * Versioned fee rules. Never edited in place: each change adds a new version,
 * and every payment records the version it was charged under.
 */
export const feeConfiguration = pgTable("fee_configuration", {
  version: integer("version").primaryKey(),
  /** Percent of the listing value in basis points (200 = 2%). */
  percentBp: integer("percent_bp").notNull(),
  /** Per-currency minimum/maximum fee in minor units. Currencies not listed can't be paid in. */
  currencyRules: jsonb("currency_rules")
    .$type<Record<string, { minMinor: number; maxMinor: number }>>()
    .notNull(),
  effectiveFrom: timestamp("effective_from", { withTimezone: true }).notNull(),
  createdBy: text("created_by").notNull(),
  note: text("note"),
  createdAt: createdAt(),
});

export const paymentStatus = pgEnum("payment_status", [
  "pending",
  "succeeded",
  "failed",
  /** Checkout abandoned, expired or replaced by a newer attempt. */
  "cancelled",
  "refunded",
]);

export const paymentPurpose = pgEnum("payment_purpose", [
  "listing_fee",
  "fee_difference",
  "featured",
]);

/**
 * Listing fee payments. Kept as financial records even if the listing or the
 * account is deleted (the links are set to null; `description` keeps the context).
 */
export const payment = pgTable(
  "payment",
  {
    id: uuid("id").primaryKey(),
    listingId: uuid("listing_id").references(() => listing.id, { onDelete: "set null" }),
    userId: text("user_id").references(() => user.id, { onDelete: "set null" }),
    /** "paypal", or "test" for the local test checkout ("stripe" if switched back). */
    provider: text("provider").notNull(),
    /** Provider's checkout reference (Stripe Checkout Session id). */
    providerRef: text("provider_ref").unique(),
    /** Provider's payment reference (Stripe PaymentIntent id), once paid. */
    providerPaymentRef: text("provider_payment_ref"),
    checkoutUrl: text("checkout_url"),
    amountMinor: bigint("amount_minor", { mode: "number" }).notNull(),
    currencyCode: char("currency_code", { length: 3 }).notNull(),
    feeConfigVersion: integer("fee_config_version")
      .notNull()
      .references(() => feeConfiguration.version),
    /** The fee breakdown shown to the publisher before paying. */
    breakdown: jsonb("breakdown").notNull(),
    purpose: paymentPurpose("purpose").notNull().default("listing_fee"),
    status: paymentStatus("status").notNull().default("pending"),
    /** Why it failed or was cancelled. */
    failureReason: text("failure_reason"),
    /** Set when a person should look at it, e.g. paid twice or paid after the listing was removed. */
    reviewNote: text("review_note"),
    description: text("description").notNull(),
    paidAt: timestamp("paid_at", { withTimezone: true }),
    /** Provider refund id, once refunded (M7: rejected in moderation). */
    refundRef: text("refund_ref"),
    refundedAt: timestamp("refunded_at", { withTimezone: true }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    index("payment_listing_idx").on(t.listingId),
    index("payment_user_idx").on(t.userId, t.createdAt),
    index("payment_status_idx").on(t.status, t.createdAt),
  ],
);

/** Provider webhook events already handled, so a retried delivery is processed once. */
export const paymentWebhookEvent = pgTable(
  "payment_webhook_event",
  {
    provider: text("provider").notNull(),
    eventId: text("event_id").notNull(),
    type: text("type").notNull(),
    receivedAt: createdAt(),
  },
  (t) => [primaryKey({ columns: [t.provider, t.eventId] })],
);

// ---------------------------------------------------------------------------
// Saved searches and alerts (M6)
// ---------------------------------------------------------------------------

export const alertFrequency = pgEnum("alert_frequency", ["instant", "daily"]);

/** Search filters as saved (the explore filters without sort and page). */
export type SavedFilters = {
  from?: string;
  to?: string;
  date?: string;
  after?: string;
  before?: string;
  minKg?: number;
  /** Parcel request searches: requests up to this weight. */
  maxKg?: number;
  minPrice?: string;
  maxPrice?: string;
  currency?: string;
  airline?: string;
};

export const savedSearch = pgTable(
  "saved_search",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    /** Which side of the marketplace this search follows: luggage space or parcel requests. */
    kind: listingKind("kind").notNull().default("space"),
    filters: jsonb("filters").$type<SavedFilters>().notNull(),
    /** Also match departures this many days either side of the chosen date(s). */
    flexDays: integer("flex_days").notNull().default(0),
    frequency: alertFrequency("frequency").notNull().default("instant"),
    alertsPaused: boolean("alerts_paused").notNull().default(false),
    /** Last alert email sent for this search (instant or digest). */
    lastEmailedAt: timestamp("last_emailed_at", { withTimezone: true }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("saved_search_user_idx").on(t.userId)],
);

/**
 * One row per (saved search, listing) match. The unique index is what stops
 * the same listing being alerted twice for the same search (spec §5.5).
 */
export const alertMatch = pgTable(
  "alert_match",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    savedSearchId: uuid("saved_search_id")
      .notNull()
      .references(() => savedSearch.id, { onDelete: "cascade" }),
    listingId: uuid("listing_id")
      .notNull()
      .references(() => listing.id, { onDelete: "cascade" }),
    matchedAt: timestamp("matched_at", { withTimezone: true }).notNull().defaultNow(),
    /** When it was included in an email. Null = not sent yet. */
    emailedAt: timestamp("emailed_at", { withTimezone: true }),
    /** Set instead of emailing, e.g. the listing ended before the email went out. */
    skippedReason: text("skipped_reason"),
  },
  (t) => [
    uniqueIndex("alert_match_unique_idx").on(t.savedSearchId, t.listingId),
    index("alert_match_pending_idx").on(t.emailedAt),
  ],
);

// ---------------------------------------------------------------------------
// Trust and moderation (M7)
// ---------------------------------------------------------------------------

export const reportTarget = pgEnum("report_target", ["listing", "user"]);
export const reportReason = pgEnum("report_reason", [
  "prohibited_items",
  "scam_or_fraud",
  "fake_or_misleading",
  "contact_misuse",
  "harassment_or_offensive",
  "other",
]);
export const reportStatus = pgEnum("report_status", ["open", "actioned", "dismissed"]);

/** Reports from visitors about a listing or a user (spec §6, §12.4). */
export const report = pgTable(
  "report",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    targetType: reportTarget("target_type").notNull(),
    listingId: uuid("listing_id").references(() => listing.id, { onDelete: "set null" }),
    targetUserId: text("target_user_id").references(() => user.id, { onDelete: "set null" }),
    /** Snapshot so the report still makes sense if the listing is deleted. */
    targetLabel: text("target_label").notNull(),
    reason: reportReason("reason").notNull(),
    details: text("details"),
    /** Signed-in reporter, if any. */
    reporterId: text("reporter_id").references(() => user.id, { onDelete: "set null" }),
    /** Optional reply address from a signed-out reporter. */
    reporterEmail: text("reporter_email"),
    /** Daily-rotating visitor hash, for rate limiting only. */
    reporterHash: text("reporter_hash").notNull(),
    /** Set when a member reports a website-messaging conversation (M9). */
    conversationId: uuid("conversation_id").references(() => conversation.id, {
      onDelete: "set null",
    }),
    status: reportStatus("status").notNull().default("open"),
    resolutionNote: text("resolution_note"),
    resolvedById: text("resolved_by_id").references(() => user.id, { onDelete: "set null" }),
    resolvedAt: timestamp("resolved_at", { withTimezone: true }),
    createdAt: createdAt(),
  },
  (t) => [
    index("report_status_idx").on(t.status, t.createdAt),
    index("report_conversation_idx").on(t.conversationId),
    index("report_listing_idx").on(t.listingId),
    index("report_user_idx").on(t.targetUserId),
    index("report_reporter_idx").on(t.reporterHash, t.createdAt),
  ],
);

export const riskRuleKind = pgEnum("risk_rule_kind", ["keyword", "route", "new_account"]);

/**
 * Rules that send a paid listing to human review instead of publishing it
 * straight away (PLAN.md decision 9).
 *   keyword:     `value` is a word or phrase found in the description, route notes or airline
 *   route:       `value` is "GB-NG" (or "GB-*" / "*-NG")
 *   new_account: `value` is "days:kg", e.g. "7:20" = account under 7 days old listing 20 kg or more
 */
export const riskRule = pgTable("risk_rule", {
  id: uuid("id").primaryKey().defaultRandom(),
  kind: riskRuleKind("kind").notNull(),
  value: text("value").notNull(),
  note: text("note"),
  enabled: boolean("enabled").notNull().default(true),
  createdById: text("created_by_id").references(() => user.id, { onDelete: "set null" }),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

/** Append-only record of every staff action (spec §8.3, §12.5). */
export const auditLog = pgTable(
  "audit_log",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    actorId: text("actor_id").references(() => user.id, { onDelete: "set null" }),
    /** Snapshot, so the log stays readable if the staff account is deleted. */
    actorEmail: text("actor_email").notNull(),
    action: text("action").notNull(),
    targetType: text("target_type").notNull(),
    targetId: text("target_id").notNull(),
    reason: text("reason"),
    details: jsonb("details"),
    createdAt: createdAt(),
  },
  (t) => [
    index("audit_log_created_idx").on(t.createdAt),
    index("audit_log_target_idx").on(t.targetType, t.targetId),
  ],
);

/* ------------------------------------------------------------------ */
/* Travel Help Centre (spec §9, PLAN.md decision 10)                    */
/* ------------------------------------------------------------------ */

/**
 * Nothing is public until a person has checked it against its official
 * source and published it. Publishing (or re-checking) sets
 * `lastReviewedAt`, which is shown next to every number and link.
 */
export const helpStatus = pgEnum("help_status", ["draft", "published"]);

export const emergencyService = pgEnum("emergency_service", [
  "police",
  "ambulance",
  "fire",
  "coastguard",
  "medical_advice",
  "tourist_help",
  "other",
]);

export const emergencyNumber = pgTable(
  "emergency_number",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    countryCode: char("country_code", { length: 2 })
      .notNull()
      .references(() => country.code),
    /** As it should be dialled locally, e.g. "112" or "1 800 463 4393". */
    number: text("number").notNull(),
    services: emergencyService("services").array().notNull(),
    /** Short extra context, e.g. "England only" or "SMS, chat and video". */
    label: text("label"),
    notes: text("notes"),
    sourceName: text("source_name").notNull(),
    sourceUrl: text("source_url").notNull(),
    status: helpStatus("status").notNull().default("draft"),
    lastReviewedAt: timestamp("last_reviewed_at", { withTimezone: true }),
    reviewedById: text("reviewed_by_id").references(() => user.id, { onDelete: "set null" }),
    sortOrder: integer("sort_order").notNull().default(0),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("emergency_number_country_idx").on(t.countryCode, t.status)],
);

export const helpLinkCategory = pgEnum("help_link_category", [
  "travel_advice",
  "entry_requirements",
  "customs",
  "embassy",
  "airport",
  "airline",
  "health",
  "other",
]);

/** An official website. `countryCode` null means it applies worldwide. */
export const helpLink = pgTable(
  "help_link",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    countryCode: char("country_code", { length: 2 }).references(() => country.code),
    category: helpLinkCategory("category").notNull(),
    title: text("title").notNull(),
    url: text("url").notNull(),
    description: text("description"),
    status: helpStatus("status").notNull().default("draft"),
    lastReviewedAt: timestamp("last_reviewed_at", { withTimezone: true }),
    reviewedById: text("reviewed_by_id").references(() => user.id, { onDelete: "set null" }),
    sortOrder: integer("sort_order").notNull().default(0),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("help_link_country_idx").on(t.countryCode, t.status)],
);

/** General guidance pages. The body is a small Markdown subset (src/lib/help-markdown.ts). */
export const helpArticle = pgTable("help_article", {
  id: uuid("id").primaryKey().defaultRandom(),
  slug: text("slug").notNull().unique(),
  title: text("title").notNull(),
  summary: text("summary").notNull(),
  body: text("body").notNull(),
  sortOrder: integer("sort_order").notNull().default(0),
  status: helpStatus("status").notNull().default("draft"),
  lastReviewedAt: timestamp("last_reviewed_at", { withTimezone: true }),
  reviewedById: text("reviewed_by_id").references(() => user.id, { onDelete: "set null" }),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

export const helpFeedbackTarget = pgEnum("help_feedback_target", [
  "country",
  "emergency_number",
  "link",
  "article",
]);

/** "Report outdated information" (spec §9.2). */
export const helpFeedback = pgTable(
  "help_feedback",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    targetType: helpFeedbackTarget("target_type").notNull(),
    /** Entry or article id; null when it's about a country page in general. */
    targetId: text("target_id"),
    countryCode: char("country_code", { length: 2 }),
    /** Snapshot of what was reported, e.g. "Nigeria · 112". */
    targetLabel: text("target_label").notNull(),
    message: text("message").notNull(),
    reporterId: text("reporter_id").references(() => user.id, { onDelete: "set null" }),
    reporterEmail: text("reporter_email"),
    reporterHash: text("reporter_hash").notNull(),
    status: reportStatus("status").notNull().default("open"),
    resolutionNote: text("resolution_note"),
    resolvedById: text("resolved_by_id").references(() => user.id, { onDelete: "set null" }),
    resolvedAt: timestamp("resolved_at", { withTimezone: true }),
    createdAt: createdAt(),
  },
  (t) => [
    index("help_feedback_status_idx").on(t.status, t.createdAt),
    index("help_feedback_reporter_idx").on(t.reporterHash, t.createdAt),
  ],
);

/* ------------------------------------------------------------------ */
/* Unused: phone verification was removed. Both tables are empty and are */
/* dropped in a later migration, once no running version reads them.    */
/* ------------------------------------------------------------------ */

export const verifiedPhone = pgTable(
  "verified_phone",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    /** HMAC of the E.164 number, for lookups without decrypting. */
    phoneHash: text("phone_hash").notNull(),
    /** AES-256-GCM encrypted E.164 number. */
    phoneEncrypted: text("phone_encrypted").notNull(),
    verifiedAt: timestamp("verified_at", { withTimezone: true }).notNull(),
  },
  (t) => [uniqueIndex("verified_phone_user_idx").on(t.userId, t.phoneHash)],
);

export const phoneOtp = pgTable(
  "phone_otp",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    phoneHash: text("phone_hash").notNull(),
    attempts: integer("attempts").notNull().default(0),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    verifiedAt: timestamp("verified_at", { withTimezone: true }),
    createdAt: createdAt(),
  },
  (t) => [
    index("phone_otp_user_idx").on(t.userId, t.createdAt),
    index("phone_otp_phone_idx").on(t.phoneHash, t.createdAt),
  ],
);

/* ------------------------------------------------------------------ */
/* Website messaging (PLAN.md decision 4)                               */
/* ------------------------------------------------------------------ */

/**
 * One conversation per enquirer per listing. Participants are kept as
 * nullable references so the other person keeps the thread if one account
 * is deleted.
 */
export const conversation = pgTable(
  "conversation",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    listingId: uuid("listing_id").references(() => listing.id, { onDelete: "set null" }),
    /** Snapshot, e.g. "London → Lagos, 20 Jan 2027". */
    listingLabel: text("listing_label").notNull(),
    enquirerId: text("enquirer_id").references(() => user.id, { onDelete: "set null" }),
    publisherId: text("publisher_id").references(() => user.id, { onDelete: "set null" }),
    lastMessageAt: timestamp("last_message_at", { withTimezone: true }).notNull(),
    enquirerReadAt: timestamp("enquirer_read_at", { withTimezone: true }),
    publisherReadAt: timestamp("publisher_read_at", { withTimezone: true }),
    /** Last new-message email to each side, so they get one per unread streak. */
    enquirerNotifiedAt: timestamp("enquirer_notified_at", { withTimezone: true }),
    publisherNotifiedAt: timestamp("publisher_notified_at", { withTimezone: true }),
    createdAt: createdAt(),
  },
  (t) => [
    uniqueIndex("conversation_listing_enquirer_idx").on(t.listingId, t.enquirerId),
    index("conversation_enquirer_idx").on(t.enquirerId, t.lastMessageAt),
    index("conversation_publisher_idx").on(t.publisherId, t.lastMessageAt),
  ],
);

export const message = pgTable(
  "message",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    conversationId: uuid("conversation_id")
      .notNull()
      .references(() => conversation.id, { onDelete: "cascade" }),
    senderId: text("sender_id").references(() => user.id, { onDelete: "set null" }),
    body: text("body").notNull(),
    /** Hidden by staff after a report. The text is kept for the record but not shown. */
    hiddenAt: timestamp("hidden_at", { withTimezone: true }),
    hiddenById: text("hidden_by_id").references(() => user.id, { onDelete: "set null" }),
    createdAt: createdAt(),
  },
  (t) => [
    index("message_conversation_idx").on(t.conversationId, t.createdAt),
    index("message_sender_idx").on(t.senderId, t.createdAt),
  ],
);

/** Blocking works both ways: neither person can message the other. */
export const userBlock = pgTable(
  "user_block",
  {
    blockerId: text("blocker_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    blockedId: text("blocked_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    createdAt: createdAt(),
  },
  (t) => [
    primaryKey({ columns: [t.blockerId, t.blockedId] }),
    index("user_block_blocked_idx").on(t.blockedId),
  ],
);

/** Listings a member has starred to come back to later. */
export const savedListing = pgTable(
  "saved_listing",
  {
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    listingId: uuid("listing_id")
      .notNull()
      .references(() => listing.id, { onDelete: "cascade" }),
    createdAt: createdAt(),
  },
  (t) => [
    primaryKey({ columns: [t.userId, t.listingId] }),
    index("saved_listing_user_idx").on(t.userId, t.createdAt),
    index("saved_listing_listing_idx").on(t.listingId),
  ],
);

// ---------------------------------------------------------------------------
// Customer support
// ---------------------------------------------------------------------------

/** Raw bytes. Both drivers accept a Buffer and return a Uint8Array or Buffer. */
const bytea = customType<{ data: Uint8Array; driverData: Uint8Array }>({
  dataType: () => "bytea",
  toDriver: (value) => Buffer.from(value),
});

export const supportStatus = pgEnum("support_status", [
  "open",
  "in_progress",
  "awaiting_customer",
  "resolved",
]);

export const supportPriority = pgEnum("support_priority", ["low", "normal", "high", "urgent"]);

/**
 * customer/staff: the conversation. note: internal, staff only. event: a
 * status change, shown to both sides.
 */
export const supportMessageKind = pgEnum("support_message_kind", [
  "customer",
  "staff",
  "note",
  "event",
]);

export const supportTicket = pgTable(
  "support_ticket",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    /** What people quote, e.g. "PP-7K3M9QTX". Random, so it can't be guessed or counted. */
    reference: text("reference").notNull(),
    /** The member who opened it. Null for a guest, or once the account is deleted. */
    userId: text("user_id").references(() => user.id, { onDelete: "set null" }),
    /** Guests only (people who can't sign in). The email is not verified. */
    guestName: text("guest_name"),
    guestEmail: text("guest_email"),
    /** Guests read their ticket through a private link; only its hash is stored. */
    accessTokenHash: text("access_token_hash"),
    /** Anonymous daily fingerprint of a guest, for rate limits. */
    visitorHash: text("visitor_hash"),
    category: text("category").notNull(),
    subject: text("subject").notNull(),
    status: supportStatus("status").notNull().default("open"),
    priority: supportPriority("priority").notNull().default("normal"),
    /** Last public message (not notes or status changes). */
    lastMessageAt: timestamp("last_message_at", { withTimezone: true }).notNull(),
    lastMessageBy: supportMessageKind("last_message_by").notNull().default("customer"),
    customerReadAt: timestamp("customer_read_at", { withTimezone: true }),
    resolvedAt: timestamp("resolved_at", { withTimezone: true }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    uniqueIndex("support_ticket_reference_idx").on(t.reference),
    uniqueIndex("support_ticket_token_idx").on(t.accessTokenHash),
    index("support_ticket_user_idx").on(t.userId, t.lastMessageAt),
    index("support_ticket_status_idx").on(t.status, t.lastMessageAt),
  ],
);

export const supportMessage = pgTable(
  "support_message",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    ticketId: uuid("ticket_id")
      .notNull()
      .references(() => supportTicket.id, { onDelete: "cascade" }),
    kind: supportMessageKind("kind").notNull(),
    authorId: text("author_id").references(() => user.id, { onDelete: "set null" }),
    body: text("body").notNull(),
    createdAt: createdAt(),
  },
  (t) => [
    index("support_message_ticket_idx").on(t.ticketId, t.createdAt),
    index("support_message_author_idx").on(t.authorId, t.createdAt),
  ],
);

/** Files sent with a message. Kept in the database: private, and backed up with it. */
export const supportAttachment = pgTable(
  "support_attachment",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    messageId: uuid("message_id")
      .notNull()
      .references(() => supportMessage.id, { onDelete: "cascade" }),
    fileName: text("file_name").notNull(),
    /** Decided from the file's own bytes, never from what the browser claims. */
    contentType: text("content_type").notNull(),
    sizeBytes: integer("size_bytes").notNull(),
    data: bytea("data").notNull(),
    createdAt: createdAt(),
  },
  (t) => [index("support_attachment_message_idx").on(t.messageId)],
);
