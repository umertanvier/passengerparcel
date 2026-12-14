import Link from "next/link";
import { LegalPage, legalMetadata } from "@/components/legal/legal-page";
import { TermsList } from "@/components/legal/terms-elements";
import { Panel, PanelSplit } from "@/components/legal/terms-panels";
import { brand } from "@/config/brand.config";

export const metadata = legalMetadata("cookies");

const COOKIES = [
  {
    name: "better-auth.session_token",
    purpose: "Keeps you signed in.",
    lasts: "Up to 30 days, or until you sign out",
  },
  {
    name: "better-auth.state",
    purpose: "Protects you while you sign in with Google or Facebook.",
    lasts: "A few minutes",
  },
];

const ANALYTICS_COOKIES = [
  {
    name: "_ga",
    purpose: "Gives your browser a random number, so that repeat visits count as one visitor.",
    lasts: "6 months",
  },
  {
    name: "_ga_ followed by an ID",
    purpose: "Remembers whether pages were read in the same visit.",
    lasts: "6 months",
  },
];

const STORAGE = [
  {
    name: "Cookie choice",
    purpose: "Remembers whether you accepted or rejected analytics cookies.",
    lasts: "6 months, then we ask again",
  },
  {
    name: "Travel checklist",
    purpose: "Remembers what you ticked in the Travel Help Centre.",
    lasts: "Until you clear it",
  },
  {
    name: "Last search",
    purpose: "Takes you back to your results from a listing.",
    lasts: "Until you close the tab",
  },
  {
    name: "Offline pages",
    purpose: "Keeps Travel Help pages you opened, so they work without a connection.",
    lasts: "Until replaced, or until you clear it",
  },
];

function Table({ caption, rows }: { caption: string; rows: typeof COOKIES }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[34rem] text-left text-base leading-6">
        <caption className="sr-only">{caption}</caption>
        <thead>
          <tr className="border-b-2 border-navy/20 text-navy [&_th]:py-3 [&_th]:pr-6 [&_th]:font-semibold">
            <th scope="col">Name</th>
            <th scope="col">What it does</th>
            <th scope="col">How long it lasts</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.name} className="border-b border-navy/12 align-top [&>*]:py-4 [&>*]:pr-6">
              <th scope="row" className="font-semibold text-navy">
                {r.name}
              </th>
              <td>{r.purpose}</td>
              <td>{r.lasts}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default function CookiesPage() {
  return (
    <LegalPage
      slug="cookies"
      intro="We set the cookies the website needs to work, and analytics cookies only if you accept them. There are none for advertising."
      related={["privacy", "terms", "acceptable-use"]}
      sections={[
        {
          id: "short-version",
          title: "The short version",
          lead: "A cookie is a small file that a website saves in your browser.",
          body: (
            <Panel statement="You can browse every listing without a single cookie from us.">
              <PanelSplit
                yes={{
                  title: "We use cookies to",
                  items: [
                    "Keep you signed in",
                    "Protect sign-in against abuse",
                    "Count visits to public pages, only if you accept",
                  ],
                }}
                no={{
                  title: "We do not use cookies to",
                  items: [
                    "Show advertising",
                    "Follow you on other websites",
                    "Run analytics without asking you first",
                  ],
                }}
              />
            </Panel>
          ),
        },
        {
          id: "our-cookies",
          title: "Essential cookies",
          lead: "Both are essential, so they do not need your consent. They are set only when you sign in.",
          body: (
            <>
              <Table caption="Essential cookies set by this website" rows={COOKIES} />
              <p>On a secure connection, their names start with “__Secure-”.</p>
            </>
          ),
        },
        {
          id: "analytics",
          title: "Analytics cookies",
          lead: "These are optional. Nothing from Google Analytics loads unless you choose Accept.",
          body: (
            <>
              <Table caption="Analytics cookies, set only if you accept" rows={ANALYTICS_COOKIES} />
              <p>If you accept, Google Analytics tells us which public pages people read.</p>
              <TermsList>
                <li>
                  <strong>What it receives:</strong> the address and title of the public page, the
                  public page before it or the name of the website that sent you, and the random
                  number above. Like any website your browser connects to, Google also sees your IP
                  address and details such as your browser, device type and language.
                </li>
                <li>
                  <strong>What we keep out:</strong> what you type or search for, your name, email
                  address and phone number, private links, and which listing you opened. Sign-in
                  pages, your dashboard, messages, payments and support requests are never reported.
                </li>
                <li>
                  <strong>Advertising:</strong> Google’s advertising features are switched off.
                </li>
              </TermsList>
            </>
          ),
        },
        {
          id: "browser-storage",
          title: "Other things kept in your browser",
          lead: "These stay on your device. They are not sent to us.",
          body: <Table caption="Information kept in your browser" rows={STORAGE} />,
        },
        {
          id: "other-companies",
          title: "Other companies",
          lead: "Some features use another company’s service, which may set its own cookies when you use it.",
          body: (
            <TermsList>
              <li>
                <strong>Cloudflare Turnstile</strong> checks that a form is being sent by a person.
              </li>
              <li>
                <strong>PayPal</strong> sets cookies on its own pages if you go there to pay.
              </li>
              <li>
                <strong>Google and Facebook</strong> set cookies on their own pages if you choose to
                sign in with them.
              </li>
              <li>
                <strong>Google Analytics</strong> sets the analytics cookies listed above, only if
                you accept them.
              </li>
            </TermsList>
          ),
        },
        {
          id: "control",
          title: "Your choices",
          lead: "You can accept or reject analytics cookies, and change your mind at any time.",
          body: (
            <>
              <p>
                Choose “Cookie settings” at the bottom of any page. If you reject analytics cookies
                after accepting them, we stop straight away and delete them from your browser.{" "}
                {brand.name} works the same whichever you choose.
              </p>
              <p>
                You can also block or delete cookies and stored data in your browser’s settings. If
                you block our essential cookies, you can still read {brand.name} but you cannot sign
                in. If we ever want to use another cookie that is not essential, we will ask you
                first and update this page. See also our{" "}
                <Link href="/legal/privacy">Privacy Policy</Link>.
              </p>
            </>
          ),
        },
      ]}
    />
  );
}
