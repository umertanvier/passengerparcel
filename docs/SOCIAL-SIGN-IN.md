# Sign in with Google and Facebook

People can create an account or sign in with one click using Google or
Facebook. Each button appears only once its keys are set, so the app works
without them.

You create the keys in Google's and Meta's developer consoles and paste them
into `.env.local` (on your computer) or into Vercel → Settings → Environment
Variables (live site). **Never send these keys to anyone, including in chat.**

After adding or changing keys, restart the dev server (locally) or
**redeploy** (Vercel). The sign-in pages are built ahead of time, so the
buttons only appear after a fresh build.

**Facebook is switched off for now** (`FACEBOOK_SIGN_IN_ENABLED` in
`src/lib/social-sign-in.ts`), even with its keys set. Meta won't publish the
app until the business is verified, and an unpublished app only works for
people with a role on it. Once it's published, set that to `true` and deploy.

## How it behaves

| Situation                                                      | What happens                                                                                                                                                              |
| -------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| New person, Google                                             | Account created and signed in. Email already confirmed by Google.                                                                                                         |
| New person, Facebook                                           | Account created and signed in. We email a confirmation link, which they need before posting, saving alerts or messaging. Facebook doesn't promise the email is confirmed. |
| Existing account (confirmed email), Google with the same email | Signed in, and Google is connected to that account.                                                                                                                       |
| Existing account, Facebook with the same email                 | Not joined automatically. They're asked to sign in with their password. Joining on an unconfirmed Facebook email could hand someone's account to a stranger.              |
| Existing account whose email was never confirmed, Google       | Not joined. Stops someone pre-registering another person's email to take over their account later.                                                                        |
| Signed in, Dashboard → Account security → Google → Connect     | Google connected, if it uses the same email.                                                                                                                              |
| Account created with Google or Facebook only                   | No password. They can set one under Account security. They can't disconnect their only way to sign in.                                                                    |
| Suspended account                                              | Refused, with the usual suspension message.                                                                                                                               |

Privacy: we keep the name and email only. The display name starts as the
first name (listings show it, and people can change it). Profile photos
aren't stored. Google and Facebook tokens are stored encrypted and never used
after sign-in. Nothing is ever posted to their accounts.

## The callback addresses

Google and Meta send people back to these addresses. Register them exactly:

| Where         | Google                                            | Facebook                                            |
| ------------- | ------------------------------------------------- | --------------------------------------------------- |
| Your computer | `http://localhost:3000/api/auth/callback/google`  | `http://localhost:3000/api/auth/callback/facebook`  |
| Live site     | `https://yourdomain.com/api/auth/callback/google` | `https://yourdomain.com/api/auth/callback/facebook` |

## Google (about 15 minutes, free)

1. Go to <https://console.cloud.google.com>, sign in, and create a project
   (e.g. "PassengerParcel").
2. **APIs & Services → OAuth consent screen** (now called "Google Auth
   Platform"):
   - User type: **External**.
   - App name "PassengerParcel", your support email, and your logo if you like.
   - Links: home page, privacy policy (`/legal/privacy`) and terms
     (`/legal/terms`) on your domain.
   - Scopes: just the defaults, `openid`, `email` and `profile`. Nothing
     else, so no Google security review is needed.
   - While it's in **Testing**, only the test users you add can sign in. Add
     your own Gmail address to try it.
3. **Clients → Create client → Web application**:
   - Authorised JavaScript origins: `http://localhost:3000` (and later
     `https://yourdomain.com`).
   - Authorised redirect URIs: the Google callback addresses above.
4. Copy the **Client ID** and **Client secret** into:
   ```
   GOOGLE_CLIENT_ID=...
   GOOGLE_CLIENT_SECRET=...
   ```
5. Restart the dev server. "Continue with Google" appears on the sign-in and
   register pages.
6. Before launch: **Publish app** on the consent screen so everyone can sign in.

## Facebook (about 20 minutes, free)

1. Go to <https://developers.facebook.com>, then **My Apps → Create app**.
   Choose the use case **Authenticate and request data from users with
   Facebook Login**.
2. **Use cases → Facebook Login → Customise**:
   - Make sure the **email** permission is added (`public_profile` is
     automatic).
   - **Settings → Valid OAuth Redirect URIs:** the Facebook callback addresses
     above. Facebook allows `http://localhost` while the app is in development
     mode.
3. **App settings → Basic:**
   - Privacy Policy URL: `https://yourdomain.com/legal/privacy`
   - Terms of Service URL (Meta’s name for it): `https://yourdomain.com/legal/terms`
   - User data deletion: "Data deletion instructions URL",
     `https://yourdomain.com/legal/privacy` (it explains that people delete
     their account under Dashboard → Account security).
   - Copy the **App ID** and **App secret** into:
     ```
     FACEBOOK_CLIENT_ID=...
     FACEBOOK_CLIENT_SECRET=...
     ```
4. Restart the dev server. "Continue with Facebook" appears.
5. In development mode only people with a role on the app (you, plus any
   testers you add under **App roles**) can sign in. Before launch switch the
   app to **Live**. Meta may ask you to complete business verification.

## Checking it works

- On the sign-in page, click **Continue with Google** and choose your account.
  You should land on the dashboard with "Welcome to PassengerParcel!".
- **Dashboard → Account security** shows Google as connected.
- If something's wrong, the sign-in page shows a plain message. The usual
  cause is a callback address that doesn't match exactly: `http` vs `https`,
  a trailing slash, or `localhost` vs `127.0.0.1`.

The automated tests (`tests/social-sign-in.test.ts`) run the whole flow with
Google and Facebook faked, so they need no keys.
