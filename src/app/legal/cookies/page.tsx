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

const STORAGE = [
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
      intro="We set only the cookies the website needs to work. There are none for advertising or tracking."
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
                  items: ["Keep you signed in", "Protect sign-in against abuse"],
                }}
                no={{
                  title: "We do not use cookies to",
                  items: [
                    "Show advertising",
                    "Follow you on other websites",
                    "Run analytics tools",
                  ],
                }}
              />
            </Panel>
          ),
        },
        {
          id: "our-cookies",
          title: "Cookies we set",
          lead: "Both are essential, so they do not need your consent. They are set only when you sign in.",
          body: (
            <>
              <Table caption="Cookies set by this website" rows={COOKIES} />
              <p>On a secure connection, their names start with “__Secure-”.</p>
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
            </TermsList>
          ),
        },
        {
          id: "control",
          title: "Your choices",
          lead: "You can block or delete cookies and stored data in your browser’s settings.",
          body: (
            <p>
              If you block our cookies, you can still read {brand.name} but you cannot sign in. If
              we ever want to use a cookie that is not essential, we will ask you first and update
              this page. See also our <Link href="/legal/privacy">Privacy Policy</Link>.
            </p>
          ),
        },
      ]}
    />
  );
}
