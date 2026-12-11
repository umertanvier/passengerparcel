# Getting paid with PayPal

When someone pays the listing fee, they pay through PayPal and the money goes
straight into **your PayPal Business account**. PassengerParcel never holds it,
and never sees card or PayPal login details.

People can pay with their PayPal balance or bank, or with a debit or credit
card **without a PayPal account** (PayPal's guest checkout).

**Never send your PayPal keys to anyone, including in chat.** Paste them into
`.env.local` (your computer) or Vercel → Settings → Environment Variables
(live site) yourself.

## What you need

| Setting                | What it is                                             | Where it comes from                         |
| ---------------------- | ------------------------------------------------------ | ------------------------------------------- |
| `PAYPAL_CLIENT_ID`     | Your app's Client ID                                   | developer.paypal.com → Apps & Credentials   |
| `PAYPAL_CLIENT_SECRET` | Your app's Secret                                      | same place, click "Show"                    |
| `PAYPAL_ENVIRONMENT`   | `sandbox` (fake money, testing) or `live` (real money) | you choose; `live` only on the live site    |
| `PAYPAL_WEBHOOK_ID`    | ID of the webhook that tells us about payments         | your app → Webhooks (required on live site) |

Sandbox and live are separate: each has its own Client ID, Secret and
webhook. Use sandbox keys on your computer and on the preview site, live keys
only on the live site.

## 1. PayPal Business account (about 10 minutes, free)

1. If you have a personal PayPal account, upgrade it to Business
   (paypal.com → Settings → Upgrade to a Business account), or sign up for a
   new Business account.
2. Confirm your email, and link and confirm your bank account so you can
   withdraw the money. PayPal may ask for ID to verify the business.
3. To let people pay by card without a PayPal account: Account settings →
   Website payments → Website preferences → **PayPal account optional: On**.
   It's on by default in many countries.

## 2. Sandbox keys for testing (about 5 minutes)

1. Go to <https://developer.paypal.com> and log in with your PayPal Business
   account.
2. Make sure the **Sandbox** toggle is selected at the top.
3. **Apps & Credentials → Create App**. Name it "PassengerParcel", type
   **Merchant**. Create.
4. Copy the **Client ID** and **Secret** into `.env.local`:
   ```
   PAYPAL_CLIENT_ID=...
   PAYPAL_CLIENT_SECRET=...
   PAYPAL_ENVIRONMENT=sandbox
   ```
5. Restart the dev server (`npm run dev`).
6. **Testing → Sandbox accounts:** PayPal has made a fake "Personal" buyer
   account for you. Click it, then "View/edit account" to see its email and
   password. That's who you'll pay as. Its money isn't real.

### Try it

1. Sign in to PassengerParcel, post a journey priced in **USD** (or GBP, EUR, CAD,
   AUD), and click **Pay and publish**.
2. You'll go to PayPal's sandbox page. Log in as the sandbox buyer and pay.
3. You come back to your receipt and the listing is live. In the sandbox
   (sandbox.paypal.com, logged in as your sandbox **Business** account) you'll
   see the payment arrive.

On your computer PayPal can't reach the webhook (it needs a public address),
so payments are completed when you come back to the receipt page. That's
normal. The webhook matters on the live site, for people who close the tab
right after paying.

## 3. Going live (real money)

1. On developer.paypal.com switch the toggle to **Live** and create a live
   app the same way (type Merchant). Copy its Client ID and Secret.
2. In the live app → **Webhooks → Add Webhook**:
   - URL: `https://yourdomain.com/api/payments/paypal/webhook`
   - Events: `Checkout order approved`, `Payment capture completed`,
     `Payment capture denied`, `Payment capture declined`
     (`CHECKOUT.ORDER.APPROVED`, `PAYMENT.CAPTURE.COMPLETED`,
     `PAYMENT.CAPTURE.DENIED`, `PAYMENT.CAPTURE.DECLINED`).
   - Save, then copy the **Webhook ID**.
3. In Vercel → Settings → Environment Variables (Production):
   ```
   PAYPAL_CLIENT_ID=<live client id>
   PAYPAL_CLIENT_SECRET=<live secret>
   PAYPAL_ENVIRONMENT=live
   PAYPAL_WEBHOOK_ID=<live webhook id>
   ```
   The live site refuses to start with sandbox settings, or without the
   webhook ID, so a mistake here can't silently lose payments.
4. Redeploy, then make one real payment yourself and refund it from Admin.

## Addresses PayPal uses

| What                       | Address                                                          |
| -------------------------- | ---------------------------------------------------------------- |
| Webhook (live site)        | `https://yourdomain.com/api/payments/paypal/webhook`             |
| After paying (set by us)   | `https://yourdomain.com/dashboard/payments/<id>?from=checkout`   |
| If they cancel (set by us) | `https://yourdomain.com/dashboard/listings/<id>/pay?cancelled=1` |

You don't register the last two anywhere: the app sends them with each payment.

## Currencies

PayPal accepts about 20 currencies, including USD, GBP, EUR, CAD and AUD. It
**doesn't** accept NGN, PKR, INR (outside India), KES, GHS or AED. The
pay page tells people when their listing's currency can't be paid and asks
them to switch it, for example to USD. The live site starts with USD fees only
(`npm run fees` adds others).

## Fees and refunds

- PayPal charges you a fee on each payment (roughly 3–5% plus a small fixed
  amount, depending on country). It's taken before the money reaches you.
- Refunds (for example when a listing is rejected in review) go back through
  PayPal automatically. PayPal may keep part of its fee.

## How it works (for developers)

- `src/server/payments/paypal.ts`: Orders v2 API. Create order → buyer
  approves on PayPal → we **capture** it when they return (or when the
  `CHECKOUT.ORDER.APPROVED` webhook arrives), only if our payment is still
  pending, so a replaced checkout is never charged. Order creation, capture and
  refund all send `PayPal-Request-Id`, so retries never charge or refund twice.
  Each order's `invoice_id` is our payment id, which PayPal won't accept twice.
- `src/app/api/payments/paypal/webhook/route.ts`: every message is checked with
  PayPal's verify-webhook-signature API before anything happens.
- Tests: `tests/payments.test.ts` → "PayPal", against a fake PayPal API.
