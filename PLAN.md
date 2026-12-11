# TravelSpace — Implementation Plan (Milestone 0 proposal)

> Status: **awaiting product-owner approval.** No application code is written until this plan is approved (spec §18).
> Source: `TravelSpace_Project_Specification.md`. Prices below are estimates and should be checked on each provider's pricing page at signup.

---

## 1. Product in one paragraph

TravelSpace is a global, search-first **classified listings** site. Travellers pay a small publication fee to post "available travel capacity" listings (route, date, kg, price/kg, contact methods). Visitors search, filter and contact publishers **off-platform** through the methods the publisher consented to. The platform never handles goods, money between users, or delivery. Revenue comes from listing fees, later from featured placements and labelled ads. Admins control which countries/routes are enabled (after legal review), moderate content, and see real supply and demand analytics, including zero-result searches. A free Travel Help Centre adds value beyond listings.

---

## 2. Unresolved decisions — with my recommended defaults

You can reply "use your defaults" or change any line. Nothing marked here is hard-coded; every value lives in the admin-editable `FeeConfiguration` / `PlatformSettings` tables.

| #   | Decision          | My recommended default                                                                                                                                              | Why                                                                                                                                                                                                                  |
| --- | ----------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | Brand             | Keep "TravelSpace" as a placeholder in one `brand.config.ts` file                                                                                                   | Rename later in one place                                                                                                                                                                                            |
| 2   | Fee base          | `fee = capacity_kg × price_per_kg × 2%`                                                                                                                             | Matches spec suggestion                                                                                                                                                                                              |
| 2a  | **Minimum fee**   | **USD 2.00 (or equivalent)**                                                                                                                                        | See §6: card processors charge ~USD 0.30 + 2.9%. On a USD 3 fee you'd lose ~13% to fees. A 1 kg × USD 5 listing would be USD 0.10, which is below Stripe's USD 0.50 minimum charge and **can't be processed at all** |
| 2b  | Maximum fee       | USD 25                                                                                                                                                              | Stops a 50 kg × USD 40 listing costing USD 40 to post                                                                                                                                                                |
| 3   | Refunds           | Full refund if an admin **rejects** a listing in moderation before it goes live. No refund if the publisher removes it, or if it is removed for breaking the rules  | Simple and defensible. Your lawyer should check consumer law                                                                                                                                                         |
| 3a  | Editing           | Free edits to description, contact and airline. Changing route, date, capacity or price **up** charges only the fee difference                                      | Stops people paying once and then changing the listing completely                                                                                                                                                    |
| 3b  | Renewal           | Renewing an expired listing (new date) = new fee                                                                                                                    | A new journey is a new listing                                                                                                                                                                                       |
| 4   | Website messaging | **Phase 1.5**: built right after the core MVP, as its own milestone (M9). The checkbox shows "coming soon" until then                                               | Needs an inbox, blocking, reporting and moderation. Adds ~25–30% to MVP effort. WhatsApp, email and phone cover launch                                                                                               |
| 5   | Phone OTP         | Twilio Verify, **optional at launch**, required only for WhatsApp/phone contact methods                                                                             | OTP costs vary a lot by country (≈USD 0.05–0.30+ each)                                                                                                                                                               |
| 6   | Payments          | **Stripe** if your company is in a Stripe-supported country. Otherwise **Paddle** or **Lemon Squeezy** (merchant of record, handles global VAT, but ~5% + USD 0.50) | Depends on where your company is registered. **I need this answer**                                                                                                                                                  |
| 7   | Currency display  | Show the original currency only. Add an "≈ approx. in USD" toggle in Phase 2                                                                                        | Avoids paid exchange-rate data and misleading conversions                                                                                                                                                            |
| 8   | Launch countries  | Software supports all ISO countries. **Every route is disabled by default** until an admin enables it with a review date and notes                                  | Spec §12.2                                                                                                                                                                                                           |
| 9   | Moderation        | Auto-publish after payment **unless** a risk rule matches (keyword list, new account + high value, flagged route). Those go to a review queue                       | Fast for honest users, with human review for risky cases                                                                                                                                                             |
| 10  | Emergency content | Admin role "Content reviewer". Each entry has a source URL and a `last_reviewed_at`. Dashboard flags entries older than 180 days                                    | Spec §9.2                                                                                                                                                                                                            |

---

## 3. Recommended stack (cost-conscious, zero local install friction)

| Layer           | Choice                                                                         | Reason                                                                                                                           |
| --------------- | ------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------- |
| Framework       | **Next.js 15 (App Router) + TypeScript**                                       | One codebase for public SEO pages, dashboard, admin and API. Server-side rendering for listing pages                             |
| UI              | **Tailwind CSS + shadcn/ui (Radix)** + lucide icons                            | Accessible components, consistent premium look, no paid UI kit                                                                   |
| Database        | **PostgreSQL** via **Drizzle ORM**                                             | Relational, typed, simple migrations                                                                                             |
| Local DB        | **PGlite** (real Postgres compiled to WASM, runs in Node)                      | You have no Docker or Postgres installed. PGlite means `npm run dev` works immediately, with nothing to install                  |
| Production DB   | **Neon** (serverless Postgres), with a separate branch for dev and prod        | Free tier to start, automatic backups, point-in-time restore                                                                     |
| Auth            | **Better Auth**                                                                | Email+password, email verification, reset, sessions, rate limiting, phone-OTP plugin, admin roles. Self-hosted, no per-user fees |
| Validation      | **Zod** schemas shared by client and server                                    | One set of rules for the form, the API and the tests                                                                             |
| Email           | **Resend** + React Email templates                                             | Verification, resets and saved-search alerts                                                                                     |
| Payments        | Stripe Checkout (or Paddle). See decision 6                                    | Hosted checkout, so card data never touches our servers                                                                          |
| Bot protection  | **Cloudflare Turnstile**                                                       | Free, privacy-friendly CAPTCHA alternative                                                                                       |
| Background jobs | **Vercel Cron** → idempotent API routes (expiry, alerts, digest)               | No extra queue service at MVP scale                                                                                              |
| Monitoring      | **Sentry** (free tier) + structured JSON logs (pino)                           |                                                                                                                                  |
| City data       | **GeoNames** `cities15000` dataset (free, CC-BY) seeded into our DB            | Autocomplete with no Google Places bill                                                                                          |
| Images          | Licensed travel photos (Unsplash licence), self-hosted, `next/image` optimised |                                                                                                                                  |
| Tests           | **Vitest** (unit/integration on PGlite) + **Playwright** (end-to-end)          |                                                                                                                                  |
| Hosting         | **Vercel Pro**                                                                 | The free Hobby plan doesn't allow commercial use                                                                                 |

### Architecture

```
Browser ──► Next.js (Vercel)
             ├─ Public pages (SSR/ISR, SEO)      /, /explore, /listings/[slug], /help/...
             ├─ App pages (auth)                 /dashboard/...
             ├─ Admin pages (role: admin/mod)    /admin/...
             ├─ Server Actions / Route Handlers  (Zod validation, rate limiting, RBAC)
             ├─ Webhooks                         /api/webhooks/stripe
             └─ Cron                             /api/cron/expire, /api/cron/alerts
                     │
                     ├──► Postgres (Neon / PGlite locally) via Drizzle
                     ├──► Resend (email)   ├──► Stripe/Paddle   ├──► Twilio Verify
                     └──► Sentry
```

Code layout: `src/app` (routes) · `src/server` (domain services: listings, fees, search, alerts, moderation) · `src/db` (schema, migrations, seed) · `src/lib/validation` (Zod) · `src/components` · `src/config/brand.config.ts`.
Business rules live in `src/server`, not in pages, so they can be tested without a browser.

---

## 4. Database outline

Main tables. All timestamps are UTC `timestamptz`. Countries use ISO 3166 codes and currencies ISO 4217.

- **user**, **session**, **account**, **verification** (Better Auth). `user.role` ∈ {user, moderator, admin}. `user.status` ∈ {active, restricted, suspended}
- **user_profile**: display_name, public_handle, home_country, timezone
- **country**: code, name, enabled_for_listings, review_date, review_notes (internal)
- **city**: id, country_code, name, ascii_name, lat, lng, population (search index on name)
- **currency**: code, name, minor_units, enabled
- **route_availability**: origin_country, destination_country (nullable = "any"), status {enabled, disabled}, reviewed_at, reviewed_by, basis_note
- **listing**: id, slug, publisher_user_id, origin_country_code, origin_city_id, destination_country_code, destination_city_id, departure_at, arrival_at?, capacity_kg (numeric), price_per_kg (numeric), currency_code, airline_name?, enquiry_deadline, description?, route_notes?, status (enum, 9 values from spec §4.2), risk_flags[], published_at, expires_at, created_at, updated_at, is_demo (bool)
- **listing_contact**: kept separate from `listing`. listing_id, method {whatsapp, email, phone, messaging}, value_encrypted, consented_at, consent_text_version
- **contact_reveal_event**: listing_id, viewer hash, ts. Used for rate limiting against scraping
- **saved_search**: user_id, name, filters (jsonb), frequency {instant, daily}, paused, last_run_at
- **saved_search_match**: saved_search_id, listing_id, notified_at. Has a **unique constraint so the same alert is never sent twice**
- **notification**: user_id, type, payload, read_at
- **search_event**: origin/destination country+city, date range, filters (jsonb, no personal data), result_count, session hash (rotating daily salt), ts
- **search_click**: search_event_id, listing_id, ts. Gives click-through rate
- **listing_report**: listing_id, reporter_user_id?, reason, details, status, resolved_by, resolved_at
- **moderation_action**: target_type, target_id, action, reason, actor_id, ts
- **admin_audit_log**: actor_id, action, entity, before/after (jsonb), ip hash, ts. Append-only
- **fee_configuration**: version, percent, min_fee, max_fee, currency_rules, effective_from. Each payment records the fee config version it used
- **payment**: listing_id, user_id, provider, provider_ref, amount, currency, fee_config_version, status {pending, succeeded, failed, refunded}, purpose {listing_fee, fee_difference, featured}
- **featured_placement**, **advertisement**: Phase 2, but tables are created now
- **help_article**, **emergency_resource**: country_code, service {police, ambulance, fire, general}, number, source_url, last_reviewed_at, reviewer_id
- **platform_setting**: key/value (listing expiry rules, moderation mode, etc.)

---

## 5. Milestones

Every milestone ends with the same **quality gate**: `typecheck` + `lint` + unit tests + `next build` all pass, and I check the feature in a browser preview before calling it done. This is how we keep things error-free.

| #       | Milestone                                                                                                                                                                                                                           | What you can see / try at the end                           |
| ------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------- |
| **M0**  | Foundation: Next.js, Tailwind, shadcn, Drizzle+PGlite, brand config, design tokens (navy/white/sky), layout, header/footer, CI scripts, `.env.example`, README                                                                      | App runs locally with the empty branded shell               |
| **M1**  | Public site: premium homepage (hero search, sections in spec §11.2 order), How It Works, About, Safety, Prohibited Content. Draft Terms/Privacy/Cookie pages **marked "draft — pending legal review"**                              | A homepage you can click around                             |
| **M2**  | Accounts: register, email verification, sign in/out, password reset, profile, account deletion request, Turnstile, rate limits, roles                                                                                               | Real sign-up flow (emails logged to the console in dev)     |
| **M3**  | Reference data + listings: countries, cities, currencies seeded; route enablement; create/edit/pause/delete listing; Zod validation; contact methods + per-method consent; my listings; status machine                              | Create a listing (left unpaid as "Pending payment")         |
| **M4**  | Search & discovery: explore page, all filters, 6 sort orders, autocomplete, "any date" / date range, pagination, filters kept in the URL, listing detail page, SEO metadata/sitemap, protected contact reveal, search-event logging | Search real (dev) listings                                  |
| **M5**  | Fees & payments: fee calculator with transparent breakdown, Stripe test-mode checkout, webhook → publish / payment failed, payment history, auto-expiry cron, renew                                                                 | Full post → pay → live → expire flow                        |
| **M6**  | Saved searches & email alerts: save/name/pause/edit/delete, matching engine, dedupe, instant or daily digest, unsubscribe link                                                                                                      | Get an alert email for a new matching listing               |
| **M7**  | Trust & admin: report listing/user, risk rules, moderation queue, suspend/restrict, audit log, admin overview, demand analytics (top routes, zero-result routes, demand vs supply), revenue, route/country config, fee settings     | Working admin dashboard on real data                        |
| **M8**  | Travel Help Centre: country pages, emergency numbers with source + last-reviewed date, embassy/airline/airport links, checklists, "report outdated info", admin content editor                                                      | Public help centre                                          |
| **M9**  | Phase 1.5: phone OTP and website messaging (inbox, block, report)                                                                                                                                                                   | Messaging contact method goes live                          |
| **M10** | Hardening: Playwright end-to-end tests for every acceptance criterion in spec §17, accessibility audit, performance, Sentry, backups, deployment and runbook docs                                                                   | Ready for production deployment (after Phase 0 legal items) |

Demo data: a `npm run seed:demo` command creates sample listings with `is_demo = true`. These show a visible **"Sample listing"** badge, and production refuses to run the command.

---

## 6. Third-party services & estimated monthly cost

| Service                              | Start                                                                                             | Growing (~10k visits/day)                |
| ------------------------------------ | ------------------------------------------------------------------------------------------------- | ---------------------------------------- |
| Vercel Pro                           | USD 20                                                                                            | USD 20–50                                |
| Neon Postgres                        | USD 0 (free)                                                                                      | USD 19                                   |
| Resend email                         | USD 0 (3k emails/month)                                                                           | USD 20                                   |
| Sentry                               | USD 0                                                                                             | USD 0–26                                 |
| Cloudflare Turnstile                 | USD 0                                                                                             | USD 0                                    |
| Twilio Verify (OTP)                  | pay per use, ≈USD 0.05–0.30+ per verification depending on country                                | ⬆ main variable cost                     |
| Stripe                               | ≈2.9% + USD 0.30 per card payment (US rates; differs by country, plus cross-border/currency fees) |                                          |
| Paddle / Lemon Squeezy (alternative) | ≈5% + USD 0.50 per payment, includes global tax handling                                          |                                          |
| Domain                               | ≈USD 15/year                                                                                      |                                          |
| **Fixed total**                      | **≈USD 20/month**                                                                                 | **≈USD 60–120/month** + usage-based fees |

**Fee economics warning:** with Stripe, a USD 3 listing fee costs ≈USD 0.39 to process (13%). With Paddle it costs ≈USD 0.65 (22%). This is why I recommend a minimum fee (decision 2a).

---

## 7. Innovative features that stay within the spec rules

Each item is a proposal for your approval. All of them use only real data.

1. **Live demand signal for travellers.** On the create-listing form: "This route was searched 37 times in the last 30 days." Shown only above a privacy threshold (e.g. ≥10 searches) and only from real data. This helps travellers decide where to post and grows supply where demand exists.
2. **"No results? Get notified" one-tap alert.** A zero-result search turns straight into a saved search. It feeds the demand analytics and wins back visitors who would otherwise leave.
3. **Flexible-date alerts.** Saved searches can match ±3 days around the chosen date.
4. **Trip-aware safety panel.** Each listing page links to the destination country's emergency numbers, customs/advisory sources and the prohibited-items policy.
5. **Auto-generated share cards.** Each listing gets a branded social-preview image (route, date, kg). This feeds the "users share their listing" growth loop at no cost.
6. **Offline emergency numbers.** The Travel Help emergency pages are cached as a PWA, so they still open without signal at an airport.
7. **Transparent fee preview.** A live breakdown as the user types, showing capacity × price × 2%, any min/max rule applied, and the final amount. This meets acceptance criterion 4.

---

## 8. Risks & pre-launch dependencies (Phase 0 — need professionals, not code)

- **Legal review** of the business model per jurisdiction: customs, aviation/airline baggage rules, courier/freight licensing, intermediary liability. This decides which routes get enabled. **This is the largest risk.** Some airlines and countries restrict carrying goods for others.
- Payment provider acceptance: some providers may classify this as higher-risk "peer-to-peer shipping". Get written confirmation of your use case before building M5 against them.
- Terms, Privacy, Cookie and Prohibited Content policies written or reviewed by a lawyer. I'll provide structured drafts clearly marked as drafts.
- Tax/VAT registration for digital services sold in the EU, UK and other regions (a merchant of record reduces this burden).
- Trademark and domain checks for the final brand.
- Data-protection: GDPR/UK GDPR/other; data-retention schedule; records of processing.
- Emergency info ownership and review schedule.
- Security review and penetration test before handling real payments.
