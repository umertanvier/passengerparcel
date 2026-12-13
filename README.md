# PassengerParcel

A global, search-first listing and discovery platform where travellers publish available luggage
capacity for a journey and visitors find them by route, date and price.
The name matches the planned domain, passengerparcel. Change it in [`src/config/brand.config.ts`](src/config/brand.config.ts).

- Product spec: `TravelSpace_Project_Specification.md` (kept outside the repo)
- Architecture, decisions and milestones: [PLAN.md](PLAN.md)

## Status

| Milestone                                                       | State   |
| --------------------------------------------------------------- | ------- |
| M0 Foundation (app shell, brand, database, tests, quality gate) | ✅ Done |
| M1 Public site & homepage                                       | ✅ Done |
| M2 Accounts (register, verify email, sign in, reset)            | ✅ Done |
| M3 Reference data & listings                                    | ✅ Done |
| M4 Public listing pages & search                                | ✅ Done |
| M5 Fees & payments                                              | ✅ Done |
| M6 Saved searches & email alerts                                | ✅ Done |
| M7 Trust, moderation & admin                                    | ✅ Done |
| M8 Travel Help Centre                                           | ✅ Done |
| M9 Phone verification & website messaging                       | ✅ Done |
| M10 Hardening & launch readiness                                | ✅ Done |

## Requirements

- Node.js 20.9+ (developed on Node 24)
- Nothing else. Locally the app uses **PGlite**, a real Postgres that runs inside Node, so you
  don't need Docker or a Postgres install.

## Getting started

```powershell
npm install
copy .env.example .env.local
npm run dev
```

Open http://localhost:3000. `npm run dev` applies database migrations first, then starts the
server. The local database is stored in `./.data/pglite` (git-ignored). Delete that folder to
start with an empty database.

> **PGlite note:** only one process can open the local database at a time. Stop `npm run dev`
> before running `npm run db:migrate` by itself.

## Scripts

| Command                                   | What it does                                                                                                         |
| ----------------------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| `npm run dev`                             | Migrate the database and start the dev server                                                                        |
| `npm run check`                           | **Quality gate:** typecheck + lint + tests + production build                                                        |
| `npm test`                                | Run unit/integration tests (Vitest, in-memory PGlite)                                                                |
| `npm run test:e2e`                        | End-to-end tests in a real browser (see "End-to-end tests")                                                          |
| `npm run build:deploy`                    | Apply migrations, then build. The production build command on Vercel                                                 |
| `npm run typecheck`                       | TypeScript check                                                                                                     |
| `npm run lint`                            | ESLint                                                                                                               |
| `npm run format`                          | Prettier (with Tailwind class sorting)                                                                               |
| `npm run db:generate`                     | Create a new SQL migration after editing `src/db/schema.ts`                                                          |
| `npm run db:migrate`                      | Apply migrations (Neon via `DATABASE_URL_UNPOOLED` if set, otherwise PGlite). Scripts read `.env.local` like the app |
| `npm run db:seed`                         | Load countries, currencies and cities (safe to re-run; `npm run dev` runs it)                                        |
| `npm run fees -- show`                    | Show the fee rules (`set-percent`, `set-currency`, `remove-currency` change them)                                    |
| `npm run jobs:alerts`                     | Run the alerts job once (production runs it daily at 05:05 UTC)                                                      |
| `npm run jobs:expire`                     | Run the expiry job once (production runs it daily at 05:00 UTC; also prunes old analytics)                           |
| `npm run seed:demo`                       | Add labelled sample listings (dev/demo only; `-- --remove` deletes them)                                             |
| `npm run db:reset`                        | Rebuild the local database if it won't open. Keeps the old copy                                                      |
| `npm run routes -- <command>`             | Enable/disable countries and routes for listings (see below)                                                         |
| `npm run user:set-role -- <email> <role>` | Set a role: `user`, `moderator` or `admin`                                                                           |
| `npm run auth:schema`                     | Regenerate auth tables after adding Better Auth plugins                                                              |

## Environment variables

See [`.env.example`](.env.example). They are validated at startup in [`src/env.ts`](src/env.ts).

| Variable                                                                                 | Purpose                                                                                                                                                                                        |
| ---------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `APP_ENV`                                                                                | `development`, `demo` or `production`. `production` requires `DATABASE_URL` and blocks demo data                                                                                               |
| `NEXT_PUBLIC_SITE_URL`                                                                   | Public base URL for canonical links, sitemap and emails                                                                                                                                        |
| `DATABASE_URL`                                                                           | Postgres connection string, Neon **pooled**. Written by `neon checkout` (the `dev` branch locally). Leave empty to use PGlite                                                                  |
| `DATABASE_URL_UNPOOLED`                                                                  | Neon **direct** connection, used only by `npm run db:migrate`. Written by `neon checkout`                                                                                                      |
| `PGLITE_DATA_DIR`                                                                        | Local PGlite folder                                                                                                                                                                            |
| `BETTER_AUTH_SECRET`                                                                     | Signs sessions and tokens (32+ chars). Required in production                                                                                                                                  |
| `RESEND_API_KEY`                                                                         | Email delivery. Empty in development: emails go to `/dev/mailbox`                                                                                                                              |
| `CONTACT_ENCRYPTION_KEY`                                                                 | 32-byte base64 key that encrypts listing contact details. Required in production; back it up                                                                                                   |
| `EMAIL_FROM`                                                                             | Sender address (domain verified in Resend)                                                                                                                                                     |
| `NEXT_PUBLIC_TURNSTILE_SITE_KEY` / `TURNSTILE_SECRET_KEY`                                | Cloudflare Turnstile bot protection. Required in production                                                                                                                                    |
| `TWILIO_ACCOUNT_SID` / `TWILIO_AUTH_TOKEN` / `TWILIO_VERIFY_SERVICE_SID`                 | Twilio Verify for phone codes. All three or none. Empty in production: phone verification is off (no new WhatsApp/phone numbers on listings). Empty in development: codes go to `/dev/mailbox` |
| `PAYPAL_CLIENT_ID` / `PAYPAL_CLIENT_SECRET` / `PAYPAL_ENVIRONMENT` / `PAYPAL_WEBHOOK_ID` | Listing-fee payments through PayPal, see [docs/PAYPAL.md](docs/PAYPAL.md). Empty outside production: a labelled local test checkout is used                                                    |
| `CRON_SECRET`                                                                            | Protects the scheduled jobs (`/api/cron/*`). Required in production                                                                                                                            |
| `SENTRY_DSN`                                                                             | Optional. Server errors are always logged as JSON; set this to also send them to Sentry                                                                                                        |
| `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET`                                              | Optional. Turns on "Continue with Google". See [docs/SOCIAL-SIGN-IN.md](docs/SOCIAL-SIGN-IN.md)                                                                                                |
| `FACEBOOK_CLIENT_ID` / `FACEBOOK_CLIENT_SECRET`                                          | Optional. Turns on "Continue with Facebook". See [docs/SOCIAL-SIGN-IN.md](docs/SOCIAL-SIGN-IN.md)                                                                                              |

## Accounts & email in development

- Register at `/register`. With no `RESEND_API_KEY` set, emails aren't sent. Open
  **http://localhost:3000/dev/mailbox** to read them and click the links. That page returns 404 in
  production. Phone verification codes appear on the same page (under "Text messages") while
  Twilio isn't configured.
- To make yourself an admin: stop the dev server, then
  `npm run user:set-role -- you@example.com admin`.
- Bot protection (Turnstile) is off locally unless you set its keys. `.env.example` lists
  Cloudflare's official test keys.
- Sign-in is rate-limited (5 attempts per minute per IP). If you lock yourself out while testing,
  wait a minute.

## Listings, countries and routes

- Every country starts **closed** for listings. A route is open when both countries are enabled,
  unless a specific route rule says otherwise (a rule always wins, in one direction only).
- In development, the seed opens a sample of 12 countries (GB, US, NG, PK, IN, AE, CA, DE, FR, KE,
  GH, BD), labelled "DEVELOPMENT SAMPLE ONLY". It never does this in production.
- Manage them in **Admin → Settings**, or from the command line. Every change records who made
  it, when, and the note you give. Stop `npm run dev` first when using the CLI with local PGlite.

  ```
  npm run routes -- list
  npm run routes -- enable-country GB --note "Reviewed by counsel, ref 2026-14"
  npm run routes -- disable-route GB NG --note "Pending review"
  npm run routes -- clear-route GB NG
  ```

- New listings are saved as **Awaiting payment** and go live once the listing fee is paid, unless
  a risk rule holds them for review (see "Trust, moderation and admin").
- Contact details are stored encrypted (AES-256-GCM), separate from the listing, with the time and
  wording version of the publisher's consent for each method.
- City data: [GeoNames](https://www.geonames.org/) via `all-the-cities` (CC BY 4.0), places with
  15,000+ people. The site footer credits GeoNames, as the licence requires.

## Fees and payments

- **Fee:** 2% of the listing value (space × price per kg), raised to a minimum or capped at a
  maximum for each currency (PLAN.md decisions 2, 2a, 2b). The form shows the breakdown live, and
  the pay page shows it again before payment.
- **Rules are versioned** in the `fee_configuration` table. Every change adds a version, and each
  payment records the version it was charged under. Change them in **Admin → Settings** or with
  `npm run fees`.
- **Fees are charged in the listing's own currency.** There are no exchange rates. Only currencies
  with a fee rule can be chosen. Production starts with **USD only** (min USD 2, max USD 25). Add
  others with `npm run fees -- set-currency GBP --min 2.00 --max 20.00 --note "why"`, but only
  currencies PayPal accepts (USD, GBP, EUR, CAD, AUD and about 20 more; the pay page explains when
  a currency isn't accepted). The local-currency
  limits in development are rough samples, not pricing decisions.
- **Payment flow:** pay page → PayPal Checkout (PayPal balance, or a card without a PayPal account;
  details never reach us) → back on our return page the payment is captured and the listing
  published. If the person closes the tab after approving, PayPal's webhook captures it instead.
  The money goes to your PayPal Business account. A declined payment marks the listing "Payment
  failed", and it can be retried. Each webhook event is processed only once. See
  [docs/PAYPAL.md](docs/PAYPAL.md).
- **Edge cases are flagged, never silently charged:** paying twice, or paying after the listing
  was removed or the trip date passed, records a note on the payment for a refund. These appear
  under **Admin → Revenue → Payments needing attention**.
- **Launch trial:** free publishing from 13 to 18 December 2026 (five whole days; it expires on
  18 December at 00:00 UTC). Change the dates, time zone or switch it off under **Admin →
  Settings → Launch trial**. While it runs, the pay page shows **Publish free**; listings still
  go through the same checks and risk review, and no payment record is made. When it ends, fees
  apply by themselves. Without PayPal keys in production, listings can then be saved but not
  published, and people are told so. (The old `FREE_LISTINGS_UNTIL` variable is no longer read.)
- **Currencies:** new listings and fees use USD or CAD. Every amount is stored and charged in its
  own currency. The exchange rate in **Admin → Settings** only produces figures marked "about".
- **Without PayPal keys** (development), the pay button goes to a clearly labelled **test
  checkout** at `/dev/checkout/…`, where you choose "pay" or "decline". No money moves. It uses the
  same code as the real webhook.
- **PayPal sandbox:** set `PAYPAL_CLIENT_ID` and `PAYPAL_CLIENT_SECRET` from your sandbox app and pay
  with a sandbox buyer account (fake money). `PAYPAL_ENVIRONMENT=live` is refused unless
  `APP_ENV=production`. A Stripe implementation is kept in `src/server/payments/stripe.ts` if you
  ever want to switch back.
- **Expiry:** `/api/cron/expire` runs daily on Vercel (`vercel.json`; needs `CRON_SECRET`). It
  expires listings after their departure date and cancels unfinished checkouts. Expired listings
  can be posted again with new dates (a new trip pays a new fee, decision 3b).
- Payment records are kept if a listing or account is deleted (the links are cleared).
- Receipts are not tax invoices. Tax/VAT, refund policy and provider approval need professional
  review before taking real payments (PLAN.md §8).

## Saved searches and alerts

- On `/explore`, signed-in users can **save a search** and get email alerts. A search with no
  results offers "Email me when a listing matches". Signed-out visitors are sent to sign in and
  brought back with the panel open.
- Options: a name, **instant** or **daily** emails, and **±3 days** around the chosen dates.
  `/dashboard/alerts` lists saved searches, with edit, pause/resume and delete (20 per account).
- **Matching uses the same filters as search**, so an alert matches exactly what the search
  would show. A search is only alerted about listings published **after** it was saved, never the
  searcher's own listings, and never sample data.
- **No duplicates:** each listing is alerted once per saved search (enforced by a unique database
  index). Listings that end before the email goes out are skipped.
- When a payment publishes a listing, matching and instant emails run straight away. The alerts
  job (`/api/cron/alerts`, daily) catches up on anything missed, retries failed sends,
  and sends daily digests (at most one per search every 23 hours).
- Every email has **unsubscribe links**: stop one search, or all alerts. Mail apps also get a
  one-click `List-Unsubscribe` header. The links are signed, so they can't be forged, and the
  unsubscribe page asks before acting, so email link-scanners can't unsubscribe people.
- Alert emails never contain contact details.
- In development without `CRON_SECRET`, you can trigger jobs from the browser:
  <http://localhost:3000/api/cron/alerts>. With a secret set (always in production), jobs need it.

## Trust, moderation and admin

- **Admin area:** `/admin`, linked from the account menu for staff. Make the first admin with
  `npm run user:set-role -- you@example.com admin` (dev server stopped), then manage roles from
  **Admin → Users**. Non-staff get a normal 404.
- **Roles:** content reviewers edit Travel Help only. Moderators review listings and reports and
  can suspend users. Admins can do everything, including roles, risk rules, countries/routes,
  fees and revenue.
- **Risk rules** (PLAN.md decision 9): a paid listing goes live straight away unless it matches a
  rule that's on, then it waits in **Review & reports**. Rule types: a keyword or phrase (whole
  words, ignoring case and accents), a route (`GB-NG`, `GB-*`, `*-NG`), or a new account with a
  lot of space (`days:kg`, e.g. `3:20`). The seed adds 13 **starter rules** (cash, gold, medicine,
  batteries, "no questions asked", gift cards…). They are a starting point, not legal advice:
  review them before launch.
- **Review decisions:** approving publishes the listing, emails the publisher and sends saved-search
  alerts. Rejecting a listing that has never been live **refunds the fee in full** through the
  payment provider (PayPal refunds use an idempotency key, so a retry never refunds twice) and
  emails the reason. A failed refund is flagged under Admin → Revenue to do by hand. A paid listing
  whose date passes before anyone reviews it is also flagged there for a refund.
- **Reports:** every listing page has "Report this listing" (about the listing, or the person who
  posted it), for signed-in and signed-out visitors. Reports are limited to 10 per visitor per day,
  and the person reported isn't told who reported them. **Three reports from different visitors
  hold a live listing for review automatically** until staff look at it.
- **Staff listing actions:** hold for review (the publisher can't undo it), remove (emails the
  publisher; no refund once a listing has been live) and restore. Every action needs a reason.
- **Suspensions** (1, 7, 30, 90 days or no end date): sign the user out, block sign-in, hide their
  listings everywhere (search, listing pages, contact details, alerts) and stop their alerts.
  Nothing is deleted, so lifting a suspension restores everything. Only admins can suspend staff,
  and nobody can suspend themselves or change their own role.
- **Audit log:** every staff action is recorded with who, when, what and why, and can't be edited
  from the app. The publisher-facing history of each listing is kept as well.
- **Overview, Demand and Revenue** count real rows only. Sample listings are never counted, and
  featured placements and advertising show as "not offered yet" rather than zero revenue. Demand
  shows most-searched routes, routes with demand but few live listings, searches with no results,
  travel months, price filters and click-through. Free-text search terms only appear once 2+
  different visitors searched them.
- **Retention:** the daily expiry job deletes search records after 400 days and contact-reveal records
  after 90 days.

## Phone verification and website messaging

- **Phone verification** (PLAN.md decision 5): a WhatsApp or phone-call number can only go on a
  listing once its owner has proved it by SMS code, either inline in the listing form ("Text me a
  code") or from **Dashboard → Profile → Verified phone numbers**. Optional for everyone else.
  Listings show "Phone number verified by text"; the wording never claims it's an identity check
  (spec §6.2). Numbers are stored encrypted, with a keyed hash for lookups.
- **Limits:** codes last 10 minutes; 5 wrong tries per code; one code per 30 seconds; 5 per hour
  and 10 per day per member; 5 per day per number across all accounts.
- **Provider:** Twilio Verify over its REST API (Twilio generates, sends and checks the codes, so
  we never store them). Expect roughly USD 0.05 to 0.30+ per verification depending on country
  (PLAN.md costs). Without Twilio settings, development uses a stand-in that shows codes in
  `/dev/mailbox`. Production refuses to start without them.
- **Website messaging** (PLAN.md decision 4): publishers can now tick "Website messaging" on a
  listing. Signed-in members with a confirmed email write from the listing page; nobody's email or
  number is shared. Conversations live in **Dashboard → Messages** (unread count in the menu).
  One email per unread streak tells the recipient a message arrived; emails never contain the
  message text.
- **Abuse controls:** at most 10 new conversations a day and 40 messages an hour per member, and
  3 messages before the other person replies. **Block** stops messages both ways (manage blocked
  members at the bottom of Messages). **Report** sends the conversation to Admin → Review &
  reports, optionally blocking at the same time.
- **Staff access is limited:** moderators can read a conversation only after one of its members
  reported it, every read is written to the audit log (`conversation.view`), and they can hide a
  message (`message.hide`) without deleting it. Deleting an account keeps the conversation for the
  other person as "Deleted account".

## Travel Help Centre

- **Public pages:** `/help` (searchable travel guidance, a checklist, guides and official
  links; the text lives in `src/content/travel-help.ts`), `/help/countries/<code>` (emergency
  numbers and official links for one country) and `/help/<article>`. Free, no account needed.
  Listing pages show a "Travelling to …" panel with the destination's main emergency number
  (once reviewed) and links to its help page.
- **Nothing is public until a person checks it** (spec §9.2, PLAN.md decision 10). Every number
  and link has an official source; publishing it, or pressing "Still correct" later, records who
  checked it and when, and that date is shown to visitors. Entries not checked for 180 days are
  flagged in Admin → Travel Help and on the Overview, and visitors see a "not checked recently"
  warning. Changing a published entry requires ticking "I've checked this against the official
  source today", so a changed number can't stay public under an old review date.
- **Starter content:** the seed adds emergency numbers for the 12 development sample countries
  and official links (UK, US and Canadian government travel advice, British embassies), copied
  from the official sources on 10 Dec 2026. They arrive as **drafts**: open each source, compare,
  then "Check and publish". It also adds 9 general guides (emergency abroad, checklists, baggage,
  safety, carrying items for others, customs, insurance), published, which staff can edit.
- **Content reviewer role:** `npm run user:set-role -- someone@example.com content_reviewer`, or
  Admin → Users. Reviewers only see Admin → Travel Help. Admins can do everything there too.
- **Articles** use a small, safe Markdown subset (headings, bullets, numbered lists, callouts,
  bold, https and on-site links) with a live preview in the editor. Text is never rendered as
  HTML.
- **Report outdated information:** a form on every country page and guide. Reports land in Admin →
  Travel Help (10 per visitor per day) to fix or dismiss, both logged in the audit log.
- **Offline:** Help pages register a service worker (`public/sw.js`) that keeps a copy of each
  help page a visitor opens, so it still opens without signal. It only handles `/help` pages;
  everything else uses the network as normal. In development it saves pages but not scripts.
- Not built (Phase 2, spec §9): currency converter and the private travel information card.

## Search and listing pages

- `/explore` searches live listings. Filters live in the URL, so any search can be shared or
  bookmarked. "From"/"To" accept a city, a country, or "City, Country", plus common names such as
  UK, USA and UAE.
- Prices are shown in the traveller's own currency and never converted. Price filters and price
  sorting compare within one currency.
- `/listings/<slug>` is the public page. Contact details are **not** in the page: visitors press
  "Show contact details", which is limited to 10 different listings per hour (40 per day) per
  visitor, and protected by Turnstile when it's configured.
- Searches, listing clicks from search, and contact reveals are logged **without personal data**:
  visitors are identified only by a hash that changes daily. These feed **Admin → Demand**.
- Sample listings (`npm run seed:demo`) carry a "Sample listing" badge, are hidden from search
  engines and the sitemap, have no real contact details, and are never shown when
  `APP_ENV=production`. The command refuses to run there.

## If the local database won't open

PGlite keeps the local database inside the dev server process. If the server is force-stopped
mid-write (closing the terminal, killing the process), the folder can be left unreadable
("PGlite failed to initialize"). This is handled for you:

- While `npm run dev` runs, a snapshot is saved to `.data/pglite-snapshots/` every 5 minutes if
  anything changed, and again when you stop the server with Ctrl+C. The newest 3 are kept.
- When `npm run dev` starts and the database won't open, it moves the damaged folder to
  `.data/pglite-damaged-<time>` and restores the newest snapshot. Only changes made after that
  snapshot are lost.

If there's no snapshot to restore, it starts a fresh, empty database (again keeping the damaged
folder). `npm run db:reset` still rebuilds from scratch on purpose, setting the old folder and its
snapshots aside. Old `pglite-backup-*` and `pglite-damaged-*` folders in `.data/` can be deleted
whenever you like.

## Database changes

1. Edit [`src/db/schema.ts`](src/db/schema.ts).
2. `npm run db:generate -- --name short_description` creates `drizzle/NNNN_*.sql`. Review it and
   commit it.
3. `npm run db:migrate` (or just restart `npm run dev`).

In production, run `npm run db:migrate` with `DATABASE_URL` set as a deploy step **before** the
new version goes live.

## Project structure

```
src/
  app/                 Routes (pages, layouts, API route handlers)
    api/health/        GET /api/health: liveness + database check
    api/cities/        GET /api/cities?country=GB&q=lon: city autocomplete (listing form)
    api/places/        GET /api/places?q=lag: city/country suggestions (search boxes)
    api/payments/paypal/webhook/  PayPal webhook
    api/cron/expire/   Daily expiry job
    api/cron/alerts/   Alerts job (daily)
    api/alerts/unsubscribe/  One-click unsubscribe (mail apps)
    alerts/unsubscribe/  Unsubscribe page linked from alert emails
    dashboard/alerts/  Saved searches and alerts
    dashboard/messages/  Inbox, conversations, block and report
    admin/             Staff area: overview, review & reports, listings, users, demand,
                       Travel Help, revenue, settings, audit log
    help/              Travel Help Centre: country pages, guides, report outdated info
    dashboard/payments/  Payment history and receipts
    dev/checkout/      Test checkout (development only)
    explore/           Search page
    listings/[slug]/   Public listing page and contact reveal
  components/
    layout/            Header, footer, logo, mobile navigation
    ui/                shadcn/ui primitives (generated, Base UI)
  components/listings/ Listing form, city autocomplete, listing actions
  config/brand.config.ts   Name, tagline, colours, navigation
  lib/listing-rules.ts Listing limits, dates, money, status rules (shared by browser and server)
  lib/search-params.ts Search filters <-> URL
  server/listings/     Listing service, search, contact reveal, analytics, encryption
  server/payments/     Fee rules, payment service, PayPal + test providers, expiry job
  server/alerts/       Saved searches, matching, alert emails, unsubscribe tokens
  server/moderation/   Reports, review queue, listing actions, suspensions, roles, risk rules, audit
  server/help/         Travel Help numbers, links, articles, outdated-info reports, starter content
  server/phone/        Phone verification: Twilio Verify client, development stand-in, limits
  server/messaging/    Conversations, messages, unread counts, blocking, reports, staff review
  lib/help.ts, lib/help-markdown.ts  Travel Help rules and the article Markdown subset
  server/admin/        Admin analytics, settings, staff access guard
  lib/risk-rules.ts    Risk rule matching (pure, shared)
  lib/fees.ts          Fee calculation (shared by the form preview and the server)
  server/reference/    Builds country, currency and city data for the seed
  db/                  Drizzle schema, connection factory, server connection
  env.ts               Validated environment configuration
drizzle/               SQL migrations (generated, committed)
scripts/               CLI scripts (migrate, seed, routes, set-role, e2e-prepare)
tests/                 Vitest tests
e2e/                   Playwright end-to-end tests (spec §17 acceptance criteria)
docs/                  Deployment guide, runbook and launch checklist
```

## End-to-end tests

`npm run test:e2e` checks every acceptance criterion in spec §17 in a real
browser (your installed Microsoft Edge; set `E2E_BROWSER_CHANNEL=chrome` to
use Chrome). It builds the app into `.next-e2e`, starts it on port 3100 with a
fresh throwaway database in `.data/e2e`, and creates test accounts with random
passwords (in the git-ignored `.data/e2e-accounts.json`). Your dev server and
local data are never touched, so it can run while `npm run dev` is open.

| Spec file                 | Covers                                                                                                                            |
| ------------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| `01-accounts`             | Register, verify email, sign in, protected pages (§17.1)                                                                          |
| `02-listings`             | Validation, consent, fee shown first, declined vs paid, review, contact visibility, pause/edit/remove/post again (§17.2–6, 9, 11) |
| `03-search-alerts`        | Search, filters, sorting, saved-search email alert, expiry job (§17.7, 8, 10, 12)                                                 |
| `04-moderation-admin`     | Reports, moderation, suspension, admin-only access, demand, revenue, countries (§17.13–16, 21)                                    |
| `05-help-legal`           | Public Travel Help, reviewed emergency numbers, legal pages, no placeholder content (§17.17, 18, 20, 22)                          |
| `06-accessibility`        | Automated WCAG 2.2 AA scans (axe) of public, member and admin pages; keyboard skip link                                           |
| `07-security-performance` | Security headers, no leaked internals, health check, page-weight budget                                                           |
| `mobile`                  | No sideways scrolling at 412 px and 320 px, phone menu, tap targets (§17.19)                                                      |

Every test also fails if the browser blocks anything under the Content
Security Policy. `npm run test:e2e:report` opens the last report, with a trace
of any failure. While iterating you can start the test server once with
`npm run e2e:server` (set the variables from `playwright.config.ts`) and run
tests with `E2E_REUSE=1`.

## Deploying and running in production

- [docs/PAYPAL.md](docs/PAYPAL.md): getting PayPal keys, sandbox testing, going live.
- [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md): Vercel, Neon, keys, PayPal webhook, cron, monitoring.
- [docs/RUNBOOK.md](docs/RUNBOOK.md): backups and restore, and what to do in common incidents.
- [docs/LAUNCH-CHECKLIST.md](docs/LAUNCH-CHECKLIST.md): the legal, payment, privacy and security
  items that need professional review before launch.

Security headers (CSP, HSTS, framing, referrer and permissions policies) are set for every page in
[`src/config/security-headers.ts`](src/config/security-headers.ts). Server errors go through
[`src/instrumentation.ts`](src/instrumentation.ts) to JSON logs and, optionally, Sentry.

## Tech stack

Next.js 16 (App Router, Cache Components) · React 19 · TypeScript · Tailwind CSS 4 ·
shadcn/ui (Base UI) · Drizzle ORM · PostgreSQL (PGlite locally, Neon in production) · Zod ·
Vitest · Playwright with axe-core.

## Known notes

- Photography is loaded from Unsplash (free Unsplash License; see `src/config/media.ts`).
  Before launch, download and self-host the images in `/public`.
- Travel Help: no emergency number or link is public until someone on your team has checked it
  against its source in Admin → Travel Help (see "Travel Help Centre"). Decide who does this and
  how often before launch (spec §15, item 10).
- Messaging has no attachments, read receipts or real-time updates (a page refresh shows new
  messages). Retention periods for messages still need deciding before launch (privacy policy).
- Legal pages are **drafts pending legal review** and say so on the page.
- `robots.txt` blocks search engines unless `APP_ENV=production`.

- `npm audit` reports 4 moderate advisories in `esbuild`, which comes in through `drizzle-kit`.
  This is a **development-only** tool and isn't included in the deployed app. Re-check when
  drizzle-kit releases an update.
- The project lives in a OneDrive folder. OneDrive syncing `node_modules` and `.next` can slow
  installs and builds. If that becomes a problem, move the project to a non-synced folder such
  as `C:\dev\passengerparcel`.
