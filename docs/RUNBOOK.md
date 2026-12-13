# PassengerParcel runbook

What to do when something goes wrong in production. Deployment and setup are
in [DEPLOYMENT.md](DEPLOYMENT.md).

Before any manual command against production: put the production
`DATABASE_URL` (and other needed keys) in your shell for that session only,
double-check which database it points at, and never paste it into a file in
the repository.

## Backups and restore

**What's backed up**

- **Database:** Neon keeps a continuous history (point-in-time restore) for
  the retention window you set (7–30 days). Also take a **weekly logical
  backup** kept outside Neon, for disasters beyond that window:

  ```sh
  pg_dump "$DATABASE_URL" --format=custom --no-owner --file passengerparcel-$(date +%F).dump
  ```

  Store it encrypted (it contains personal data) in a separate account, e.g.
  an S3 bucket with versioning and a 90-day expiry. Delete older copies: the
  privacy policy promises deleted accounts don't stay around for ever.

- **Secrets:** `CONTACT_ENCRYPTION_KEY`, `BETTER_AUTH_SECRET` and the
  provider keys, in a password manager with at least two people able to
  reach it. The database backup is useless for contact details without
  `CONTACT_ENCRYPTION_KEY`.
- **Code:** Git. **Uploaded files:** none (the app stores none).

**Restoring after bad data or a bad migration**

1. Pause writes if the damage is ongoing: Vercel → Settings → Deployment
   Protection, or promote a maintenance deployment.
2. In Neon, create a branch **from a time just before the incident**
   (Branches → Create → point in time). Don't restore over `production` yet.
3. Check the branch: connect with `psql` and confirm the data looks right.
4. Either point `DATABASE_URL` at the restored branch and redeploy, or copy
   only the damaged rows back. Restoring the whole database loses everything
   written since that time (new listings, payments): check PayPal for
   payments made in that window and reconcile them by hand.
5. Write down what happened and when (see Incident record below).

**Test restores** every quarter: restore last week's `pg_dump` into a new Neon
branch, run the app against it locally, and sign in.

## Common incidents

### Site down or `/api/health` returns 503

1. Vercel status page and Neon status page.
2. Vercel → Logs, filter `level:error`. "connection" or "timeout" errors mean
   the database: check Neon (compute suspended? connection limit? Use the
   pooled URL).
3. If the latest deployment caused it, promote the previous one.

### A deployment broke something

Promote the previous deployment (Vercel → Deployments). Migrations aren't
undone, so if the new migration itself is wrong, write a new migration that
fixes it forward; don't edit an applied migration file.

### Emails not arriving

1. Resend dashboard → Logs: bounced, blocked or not sent at all?
2. Domain still verified (SPF/DKIM)? A changed DNS record breaks sending.
3. Alert emails specifically: run the job by hand and read the JSON result:
   `curl -H "Authorization: Bearer $CRON_SECRET" https://yourdomain.com/api/cron/alerts`

### Payment taken but listing not live

1. Admin → Revenue → "Payments needing attention".
2. developer.paypal.com → your live app → Webhooks events: failed deliveries?
   Fix the cause (a wrong `PAYPAL_WEBHOOK_ID` is the usual one) and click
   **Resend**. Webhook handling is idempotent, so resending is safe.
   Also: if the person opens their receipt page (Dashboard → Payments), the
   app asks PayPal directly and finishes the payment.
3. If the listing was held for review, approve or reject it in Admin →
   Review & reports (rejecting refunds the fee).

### Phone codes not arriving

Twilio console → Verify → Logs. Blocked country or fraud-guard blocks are
the usual causes. The app limits codes per user, per number and per hour
(see `PHONE_LIMITS`), so a user who retried many times must wait.

### Listings not expiring

Run the expiry job by hand:
`curl -H "Authorization: Bearer $CRON_SECRET" https://yourdomain.com/api/cron/expire`.
Then check Vercel → Cron Jobs for failed runs.

### Spam or scam wave

1. Admin → Review & reports: remove listings, suspend accounts (suspension
   signs them out, hides their listings and stops their alerts).
2. Admin → Settings → risk rules: add keywords or routes so new listings with
   them are held for review.
3. If it's automated sign-ups, check Turnstile is working (Cloudflare
   dashboard) and consider closing the affected route.
4. Reports about illegal content or a threat to someone's safety: follow the
   legal escalation process in the launch checklist, and keep the evidence
   (don't delete; removing a listing keeps it in the database).

### Suspected data breach or leaked key

1. **Rotate** the leaked key at the provider and update it in Vercel, then
   redeploy. Rotating `BETTER_AUTH_SECRET` signs everyone out (acceptable).
   `CONTACT_ENCRYPTION_KEY` can't be rotated without re-encrypting stored
   contacts: treat a leak of it as a breach of contact details.
2. Check the admin audit log (Admin → Audit log) for staff actions you don't
   recognise, and Neon's access logs.
3. Personal data breach: under UK/EU GDPR you may have to tell the regulator
   **within 72 hours** and affected users without undue delay. Contact your
   legal adviser immediately; record what happened, what data, how many
   people, and what you did.

### Someone asks for their data or to be deleted

Users can delete their own account (Dashboard → Account security). For other privacy
requests (access, correction), verify it's really them by replying from the
email on the account, then answer within one month. Record the request.

## Incident record

For every incident, write down: when it started and ended, what users saw,
the cause, what you did, and what will stop it happening again. Keep these;
regulators and payment providers may ask.
