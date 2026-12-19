import Link from "next/link";
import { EyeOffIcon, HandCoinsIcon, LockKeyholeIcon, ShieldCheckIcon } from "lucide-react";
import { LegalPage, legalMetadata } from "@/components/legal/legal-page";
import { TermsList } from "@/components/legal/terms-elements";
import {
  Panel,
  PanelBand,
  PanelLinks,
  PanelPoints,
  PanelSplit,
} from "@/components/legal/terms-panels";
import { brand } from "@/config/brand.config";
import {
  CONTACT_REVEAL_RETENTION_DAYS,
  SEARCH_EVENT_RETENTION_DAYS,
} from "@/server/admin/analytics";

export const metadata = legalMetadata("privacy");

export default function PrivacyPage() {
  return (
    <LegalPage
      slug="privacy"
      intro="We collect what we need to run the service, and we never show your contact details without your consent."
      related={["cookies", "terms", "acceptable-use", "disputes"]}
      sections={[
        {
          id: "at-a-glance",
          title: "At a glance",
          lead: `This explains how ${brand.name} (“we”, “us”) uses personal data when you visit the website, have an account or contact us.`,
          body: (
            <Panel statement="Your data is for running the service. It is not for sale.">
              <PanelPoints
                points={[
                  {
                    icon: HandCoinsIcon,
                    title: "Not sold",
                    body: "We do not sell personal data or use it for advertising.",
                  },
                  {
                    icon: EyeOffIcon,
                    title: "Shown by choice",
                    body: "A contact method appears on your listing only if you select it and agree to it.",
                  },
                  {
                    icon: LockKeyholeIcon,
                    title: "Protected",
                    body: "Listing contact details are encrypted in our database, and passwords are stored only as hashes.",
                  },
                  {
                    icon: ShieldCheckIcon,
                    title: "No documents",
                    body: "We do not ask for passport scans, tickets or other travel documents.",
                  },
                ]}
              />
            </Panel>
          ),
        },
        {
          id: "what-we-collect",
          title: "What we collect",
          lead: "Most of it you give us yourself. A little is recorded when you use the website.",
          body: (
            <TermsList>
              <li>
                <strong>Account.</strong> Your name or display name, email address and password (as
                a hash).
              </li>
              <li>
                <strong>Google or Facebook sign-in.</strong> If you use it, they send us your name,
                your email address and an ID for your account with them. We do not see your password
                with them, and we never post anything there.
              </li>
              <li>
                <strong>Listings.</strong> Route, dates, space, price, airline, description and the
                contact methods you choose. A phone number is optional. If you add one, only you can
                see it unless you choose to display it.
              </li>
              <li>
                <strong>Parcel requests.</strong> The item, a description of its contents,
                approximate weight, route, the date it is needed by, an optional budget and the
                contact methods you choose. We also record when you confirmed each safety statement,
                and which version of them you accepted.
              </li>
              <li>
                <strong>Messages.</strong> What you send and receive through website messaging.
              </li>
              <li>
                <strong>Support requests.</strong> What you write, the files you attach and our
                replies. If you contact us without signing in, also your name and email address.
              </li>
              <li>
                <strong>Payments.</strong> The amount, currency, status and PayPal’s reference.
                PayPal handles your card or bank details. We never see or store them.
              </li>
              <li>
                <strong>Safety.</strong> Reports, blocks and moderation decisions.
              </li>
              <li>
                <strong>Sign-in sessions.</strong> The IP address and browser you signed in from, so
                that we can protect accounts.
              </li>
              <li>
                <strong>Searches.</strong> What was searched for and which listings were opened,
                without your name. To count visitors and limit abuse we use a code made from your IP
                address and browser. It changes every day and cannot be turned back into them.
              </li>
              <li>
                <strong>Visits, only if you accept analytics cookies.</strong> Google Analytics
                records which public pages were read, with a random number for your browser. We do
                not send it what you type, your account or contact details, or your private pages.
              </li>
            </TermsList>
          ),
        },
        {
          id: "why",
          title: "Why we use it",
          lead: "We use personal data only where there is a good reason to.",
          body: (
            <TermsList>
              <li>
                <strong>To provide the service you asked for:</strong> your account, listings,
                messages, alerts, payments and support.
              </li>
              <li>
                <strong>With your consent:</strong> to show the contact methods you choose, and to
                send search alerts, and to count visits with Google Analytics. You can withdraw it
                at any time. For analytics, use “Cookie settings” at the bottom of any page.
              </li>
              <li>
                <strong>To keep people safe and improve the service:</strong> preventing fraud and
                abuse, enforcing our rules, keeping a record of senders’ safety statements in case
                of a report or a request from an authority, fixing errors and understanding which
                routes people search for.
              </li>
              <li>
                <strong>To meet legal duties:</strong> such as keeping financial records and
                answering lawful requests.
              </li>
            </TermsList>
          ),
        },
        {
          id: "who-sees-it",
          title: "Who can see it",
          lead: "Other users see what you publish. Our staff see what they need for their job.",
          body: (
            <>
              <Panel statement="Staff read a private conversation only when someone in it reports it, and each time is logged.">
                <PanelSplit
                  yes={{
                    title: "Anyone can see",
                    items: [
                      "Your display name",
                      "Your live listings and parcel requests",
                      "The month you joined",
                    ],
                  }}
                  no={{
                    title: "Never public",
                    items: [
                      "Your account email address",
                      "Your messages and support requests",
                      "Your searches, alerts and saved listings",
                      "Your payments",
                    ],
                  }}
                />
              </Panel>
              <h3>Companies that help us run the service</h3>
              <p>They handle data for us, and only when the feature is used:</p>
              <TermsList>
                <li>
                  <strong>Vercel</strong> hosts the website, and <strong>Neon</strong> hosts the
                  database, including support attachments.
                </li>
                <li>
                  <strong>Resend</strong> sends our emails.
                </li>
                <li>
                  <strong>PayPal</strong> takes payments, under its own privacy policy.
                </li>
                <li>
                  <strong>Cloudflare Turnstile</strong> checks that forms are sent by people.
                </li>
                <li>
                  <strong>Sentry</strong> may receive technical error reports. We leave out cookies,
                  form contents and the private parts of web addresses.
                </li>
                <li>
                  <strong>Google and Facebook</strong>, if you choose to sign in with them.
                </li>
                <li>
                  <strong>Google Analytics</strong> counts visits to public pages, only if you
                  accept analytics cookies. Its advertising features are switched off.
                </li>
              </TermsList>
              <p>
                These companies may handle data in other countries, including the United States,
                where the rules can differ from those where you live. We may also share data with
                the authorities when the law requires it or to prevent serious harm.
              </p>
            </>
          ),
        },
        {
          id: "how-long",
          title: "How long we keep it",
          lead: "Account data stays until you delete your account. Some records are removed automatically, and some have to stay.",
          body: (
            <>
              <TermsList>
                <li>
                  <strong>Search records:</strong> deleted after {SEARCH_EVENT_RETENTION_DAYS} days.
                </li>
                <li>
                  <strong>Records of who opened contact details:</strong> deleted after{" "}
                  {CONTACT_REVEAL_RETENTION_DAYS} days.
                </li>
                <li>
                  <strong>Sign-in sessions:</strong> expire 30 days after you last used them.
                </li>
                <li>
                  <strong>Analytics:</strong> the cookies last up to 6 months, or until you reject
                  them. Google deletes its records of individual visits after the period set in our
                  Google Analytics account.
                </li>
              </TermsList>
              <Panel statement="When you delete your account">
                <PanelSplit
                  yes={{
                    title: "Deleted",
                    items: [
                      "Your profile and sign-in details",
                      "Your listings and their contact details",
                      "Your saved listings and alerts",
                    ],
                  }}
                  no={{
                    title: "Kept, no longer linked to an account",
                    items: [
                      "Messages you sent, so the other person keeps their conversation",
                      "Support conversations and files",
                      "Payment records",
                      "Reports and moderation records",
                    ],
                  }}
                />
                <PanelBand title="No fixed end date">
                  The records on the second list have no automatic deletion date. We keep them while
                  we need them for safety, disputes or legal duties. You can ask us to delete yours.
                </PanelBand>
              </Panel>
            </>
          ),
        },
        {
          id: "your-rights",
          title: "Your choices and rights",
          lead: "You can see and change most of your data yourself, and ask us for the rest.",
          body: (
            <>
              <TermsList>
                <li>Change your profile, contact methods and alerts in your dashboard.</li>
                <li>
                  Delete your account under Account security. We email you a link to confirm it.
                </li>
                <li>Unsubscribe from alerts with the link in every alert email.</li>
                <li>
                  Depending on where you live, you can ask for a copy of your data, or ask us to
                  correct, delete, move or stop using it.
                </li>
                <li>You can also complain to the data protection authority where you live.</li>
              </TermsList>
              <Panel statement="Choose the privacy topic on the contact page to make a request.">
                <PanelLinks
                  links={[{ href: "/contact?topic=privacy", label: "Make a privacy request" }]}
                />
              </Panel>
              <p>We may need to check that the account is yours before we act.</p>
            </>
          ),
        },
        {
          id: "security",
          title: "Security, and private support links",
          lead: "We use encrypted connections and limit staff access by role. No website can promise perfect security.",
          body: (
            <>
              <p>
                If you contact us without signing in, we give you a private link to the
                conversation. Anyone who has that link can read it, so keep it to yourself.
              </p>
              <p>
                If you think someone has got into your account, change your password and{" "}
                <Link href="/contact?topic=account">tell us</Link>.
              </p>
            </>
          ),
        },
        {
          id: "changes",
          title: "Changes to this policy",
          lead: "We will update this page when what we do changes, with the date at the top. We will tell you about important changes.",
          body: (
            <p>
              Our <Link href="/legal/cookies">Cookie Policy</Link> covers what is stored in your
              browser, including analytics cookies and how to refuse them.
            </p>
          ),
        },
      ]}
    />
  );
}
