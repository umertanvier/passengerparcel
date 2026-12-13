# Launch checklist

Everything here needs a person, and most of it a qualified professional. The
software can't decide these for you. Spec §18 asks for this list: legal,
payment, privacy and security items needing professional review.

## Legal (a lawyer in each country you operate from or open)

- [ ] **Business structure and registration.** Which company runs
      PassengerParcel, where it's registered, and its liability insurance.
- [ ] **All legal documents** (`/legal`): published, but not checked by a
      lawyer. Have them reviewed for each launch country: the platform-only role, the user's
      responsibility for what they carry, fees and refunds, account
      suspension, and governing law. The terms must not claim immunity from
      liability; they don't, and should stay that way.
- [ ] **Customs and aviation rules per route.** Carrying goods for other
      people can breach customs law, airline conditions of carriage and
      dangerous-goods rules. Open each country (Admin → Settings) only after
      this review, and record it in the review note.
- [ ] **Prohibited items list** (`/legal/prohibited-items`) checked against
      airline and customs rules.
- [ ] **Online safety and platform laws:** e.g. the UK Online Safety Act and
      EU Digital Services Act (notice-and-action, reporting, transparency).
      The report and moderation tools exist; the processes and published
      contact points need a legal check.
- [ ] **Escalation to authorities:** who decides when a report goes to the
      police (e.g. suspected smuggling or trafficking), and how evidence is
      preserved.
- [ ] **Consumer law:** clear pricing (the fee is shown before payment),
      cancellation and refund rights for the listing fee.

## Payments (accountant and payment provider)

- [ ] Launch trial dates checked under Admin → Settings (13 to 18 December
      2026 by default). PayPal live keys in place before it ends, so people
      can keep publishing. `FREE_LISTINGS_UNTIL` in Vercel is no longer used.
- [ ] CAD fee limits and the USD–CAD rate checked under Admin → Settings.

- [ ] PayPal **Business** account verified (identity and bank account
      confirmed), so payments can be received and withdrawn.
- [ ] Guest card payments switched on in PayPal (Account settings → Website
      payments → PayPal account optional), so people without PayPal can pay.
- [ ] **Tax:** VAT/GST on listing fees in each country you sell to (an
      accountant). Receipts currently say they're not tax invoices.
- [ ] Fee levels and currencies confirmed (`npm run fees`); refund policy
      matches the terms.
- [ ] PayPal fraud settings reviewed; dispute (chargeback) process agreed.
- [ ] Confirm the business model is allowed under PayPal's Acceptable Use
      Policy for your countries (courier/peer-to-peer goods marketplaces can
      be restricted). Ask PayPal if unsure: a frozen account holds your money.

## Privacy (data-protection adviser)

- [ ] **Privacy Policy** (`/legal/privacy`) and **Cookie Policy**: to be
      reviewed. List every processor: Vercel, Neon, Resend, PayPal,
      Twilio, Cloudflare, Sentry (if used).
- [ ] Data-processing agreements signed with each of those processors, and
      international transfer safeguards (data leaves the UK/EU).
- [ ] Register with the regulator if required (UK: ICO fee).
- [ ] Records of processing; a data-protection impact assessment is advisable
      (identity-linked travel plans and phone numbers).
- [ ] Retention periods confirmed: messages, search logs (stored with a
      hashed visitor id), reports, backups (see RUNBOOK.md).
- [ ] Breach response: who is responsible for the 72-hour notification.

## Security

- [ ] **Independent security review / penetration test** before launch, at
      least of sign-in, payments, contact reveal, messaging and admin.
- [ ] Secrets generated fresh for production and stored in a password
      manager by two people (DEPLOYMENT.md). `CONTACT_ENCRYPTION_KEY` backed
      up offline.
- [ ] Two-factor authentication on every provider account: GitHub, Vercel,
      Neon, PayPal, Resend, Twilio, Cloudflare, Sentry, domain registrar.
- [ ] Admin accounts: only the people who need them; review roles quarterly
      (Admin → Users). Staff use strong unique passwords.
- [ ] `npm audit` reviewed. Some advisories are in development tools only; fix
      any that affect production dependencies.
- [ ] Content Security Policy allows inline scripts (needed for prerendered
      pages, see `src/config/security-headers.ts`). Reconsider if the pen test
      recommends nonces; that would make every page render per request.

## Google and Facebook sign-in (if switched on)

- [ ] Google: OAuth consent screen **published** (not "Testing", which only
      lets listed test users sign in), with the privacy policy and terms
      links, and your domain verified.
- [ ] Meta: app switched to **Live** mode, business verification done if Meta
      asks, privacy policy URL and data-deletion instructions URL filled in.
- [ ] Both: production callback URLs registered exactly
      (`https://yourdomain.com/api/auth/callback/google` and `/facebook`).
- [ ] Privacy adviser has reviewed the "Google or Facebook sign-in" paragraph
      in the Privacy Policy.

## Product and operations

- [ ] Accessibility: automated WCAG AA checks pass (`npm run test:e2e`). Also
      test with a keyboard only and with a screen reader (NVDA or VoiceOver)
      on the main flows: search, register, post and pay, contact.
- [ ] Travel Help: every emergency number and link checked against its
      official source. The starting list was checked on 13 December 2026. Set
      a recurring review (Admin → Travel Help).
- [ ] Starter risk rules (Admin → Settings) reviewed and adjusted.
- [ ] Replace licensed Unsplash images with self-hosted copies (see
      `src/config/media.ts`) and keep the licence records.
- [ ] Admin → Customer Support checked every day; moderation cover agreed (who reviews reports,
      how quickly, at weekends).
- [ ] Uptime monitor and error alerts set up (DEPLOYMENT.md §4); first backup
      restore tested (RUNBOOK.md).
- [ ] No demo data in production: `npm run seed:demo` refuses to run with
      `APP_ENV=production`; also check the live site before announcing it.
