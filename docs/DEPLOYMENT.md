# Deploying PassengerParcel

The production setup PLAN.md chose: **Vercel Pro** (hosting and cron), **Neon
Postgres** (database, backups and point-in-time restore), **Resend** (email),
**PayPal** (listing fees), **Twilio Verify** (phone codes), **Cloudflare
Turnstile** (bot checks) and optionally **Sentry** (error alerts).

Don't launch until the items in [LAUNCH-CHECKLIST.md](LAUNCH-CHECKLIST.md)
are done, especially the legal ones.

## 1. Environments

Use three separate environments. Never point preview or local code at the
production database.

| Environment | `APP_ENV`     | Database                               | Keys                          |
| ----------- | ------------- | -------------------------------------- | ----------------------------- |
| Local       | `development` | PGlite folder (`.data/pglite`)         | none needed (dev stand-ins)   |
| Preview     | `demo`        | Neon branch `preview` (copy, no users) | PayPal **sandbox** keys       |
| Production  | `production`  | Neon `main` branch                     | live keys, all required below |

`APP_ENV=production` turns on strict checks: the app refuses to start if a
required setting is missing (see `src/env.ts`), demo data can't be seeded,
search engines may index the site and the development mailbox and test
checkout are switched off.

## 2. One-time setup

### Neon (database)

The project is already linked: `neon.ts` and `.neon` (project
`silent-night-55153030`). Branches: **`production`** for the live site, and
**`dev`** for your computer (made with `neon checkout dev --create`; it
expires after 7 days under the `neon.ts` policy, so recreate it the same way).
`neon checkout <branch>` writes that branch's `DATABASE_URL` (pooled) and
`DATABASE_URL_UNPOOLED` (direct) into `.env.local`.

1. Keep the Neon project in the region closest to your Vercel functions region.
2. In Vercel set `DATABASE_URL` to the **production** branch's pooled string
   (host contains `-pooler`) and `DATABASE_URL_UNPOOLED` to its direct one
   (`neon env pull` while on `production`, or the Neon console → Connect).
   The app uses the pooled one through `pg` with Vercel's `attachDatabasePool`;
   migrations use the direct one.
3. Set **history retention** (point-in-time restore window) to at least
   7 days on the paid plan, 30 days once you have real traffic.
4. Create a `preview` branch for preview deployments.

### Secrets

Generate each one once and store it in a password manager as well as in
Vercel. **Losing `CONTACT_ENCRYPTION_KEY` makes every stored contact detail
and verified phone number unreadable**; there is no recovery.

```sh
node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"   # BETTER_AUTH_SECRET
node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"   # CONTACT_ENCRYPTION_KEY
node -e "console.log(require('crypto').randomBytes(24).toString('hex'))"      # CRON_SECRET
```

### Vercel project

1. Import the Git repository. Framework: Next.js.
2. **Build command: `npm run build:deploy`** (applies database migrations,
   then builds). Set it for Production only; previews use `npm run build`
   against their own Neon branch.
3. Environment variables (Production), all from `.env.example`:

   | Variable                                                                                   | Notes                                                                        |
   | ------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------- |
   | `APP_ENV`                                                                                  | `production`                                                                 |
   | `NEXT_PUBLIC_SITE_URL`                                                                     | `https://yourdomain.com` (no trailing slash)                                 |
   | `DATABASE_URL`                                                                             | Neon pooled URL                                                              |
   | `BETTER_AUTH_SECRET`, `CONTACT_ENCRYPTION_KEY`, `CRON_SECRET`                              | generated above                                                              |
   | `RESEND_API_KEY`, `EMAIL_FROM`                                                             | sender domain verified in Resend (SPF, DKIM, DMARC)                          |
   | `NEXT_PUBLIC_TURNSTILE_SITE_KEY`, `TURNSTILE_SECRET_KEY`                                   | widget limited to your domain                                                |
   | `PAYPAL_CLIENT_ID`, `PAYPAL_CLIENT_SECRET`, `PAYPAL_WEBHOOK_ID`, `PAYPAL_ENVIRONMENT=live` | live app keys, see PayPal below                                              |
   | `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_VERIFY_SERVICE_SID` (optional)          | Verify service with SMS and fraud guard on. Empty: phone verification is off |
   | `SENTRY_DSN` (optional)                                                                    | server errors are always logged; this also alerts you                        |
   | `GOOGLE_CLIENT_*`, `FACEBOOK_CLIENT_*` (optional)                                          | one-click sign-in, see `docs/SOCIAL-SIGN-IN.md`                              |

4. Add your domain. HTTPS is automatic; the app sends HSTS once
   `NEXT_PUBLIC_SITE_URL` starts with `https://`.
5. Cron jobs come from `vercel.json`: expiry daily at 05:00 UTC, alerts daily
   at 05:05 UTC (the Vercel Hobby plan allows daily jobs only). On Pro, hourly
   expiry (`5 * * * *`) and alerts every 10 minutes (`*/10 * * * *`) are better. Vercel sends `Authorization: Bearer $CRON_SECRET`
   automatically when `CRON_SECRET` is set.

### PayPal

Full steps: [PAYPAL.md](PAYPAL.md). In short:

1. In your **live** PayPal app add a webhook for
   `https://yourdomain.com/api/payments/paypal/webhook` with events
   `CHECKOUT.ORDER.APPROVED`, `PAYMENT.CAPTURE.COMPLETED`,
   `PAYMENT.CAPTURE.DENIED`, `PAYMENT.CAPTURE.DECLINED`.
   Its ID is `PAYPAL_WEBHOOK_ID`.
2. Only add fee rules for currencies PayPal accepts (`npm run fees`).
3. Test the whole flow once with sandbox keys on the preview deployment first.

### First production data

Run once, from your machine, with the production branch's `DATABASE_URL`,
`DATABASE_URL_UNPOOLED` **and `APP_ENV=production`** set in your shell (shell
values override `.env.local`; without `APP_ENV=production` the seed adds
development sample data):

```sh
npm run db:migrate
npm run db:seed          # countries, currencies, cities, starter fee and risk rules
npm run user:set-role -- you@yourdomain.com admin   # after registering on the site
```

Then, as admin: review and **open countries** (Admin → Settings) only after
the customs and airline checks in the launch checklist, review the starter
risk rules, and check and publish Travel Help emergency numbers.

## 3. Every deployment

1. `npm run check` (typecheck, lint, unit tests, build) and `npm run test:e2e`
   must pass. CI should run both on every pull request.
2. **Database changes must be backward-compatible** with the code that's
   currently live, because migrations run before the new code takes over and
   the old code keeps serving for a minute. Add columns and tables first;
   remove or rename them in a later deployment once nothing uses them.
3. Merge to the production branch. Vercel runs `build:deploy`: migrations,
   then the build. If either fails, the old version stays live.
4. After it's live: open `/api/health` (expects `{"status":"ok"}`), sign in,
   and load a listing page.

Rolling back code: Vercel → Deployments → previous deployment → **Promote**.
This does not undo migrations, which is why they must stay
backward-compatible.

## 4. Monitoring

- **Uptime:** point an uptime monitor (Better Stack, UptimeRobot) at
  `https://yourdomain.com/api/health` every minute. 503 means the database is
  unreachable.
- **Errors:** every server error is a JSON log line with `"level":"error"`
  (Vercel → Logs, filter `level:error`). With `SENTRY_DSN` set they also go to
  Sentry: create an alert rule for new issues. Request headers, cookies and
  query strings are never sent.
- **Cron:** Vercel → Settings → Cron Jobs shows each run. Alerts not arriving
  usually means the alerts job is failing; run it by hand (runbook).
- **Payments:** Admin → Revenue lists payments needing attention; PayPal's
  webhook events page (developer.paypal.com → your app → Webhooks events)
  shows failed deliveries (PayPal retries for 3 days).
