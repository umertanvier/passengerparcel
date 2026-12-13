import Link from "next/link";
import { LegalPage, legalMetadata } from "@/components/legal/legal-page";
import { TermsList } from "@/components/legal/terms-elements";
import {
  Panel,
  PanelBand,
  PanelLinks,
  PanelRoute,
  PanelSplit,
} from "@/components/legal/terms-panels";

export const metadata = legalMetadata("disputes");

export default function DisputesPage() {
  return (
    <LegalPage
      slug="disputes"
      intro="Most problems are misunderstandings, and talking early solves them. Here is what to do when it does not."
      related={["refunds", "liability", "acceptable-use", "terms"]}
      sections={[
        {
          id: "with-a-user",
          title: "A problem with another user",
          lead: "An arrangement is a private agreement between two people, so it is for the two of you to settle.",
          body: (
            <>
              <Panel statement="Start with the other person, in writing.">
                <PanelRoute
                  steps={[
                    {
                      title: "Talk",
                      body: "Say what went wrong and what would put it right. Give them time to answer.",
                    },
                    {
                      title: "Keep proof",
                      body: "Save messages, photos, receipts and the listing.",
                    },
                    {
                      title: "Get help",
                      body: "Report rule-breaking to us. Go to the police if you suspect a crime.",
                    },
                  ]}
                />
              </Panel>
              <Panel statement="We can act on our rules. We cannot act as a judge.">
                <PanelSplit
                  yes={{
                    title: "We can",
                    items: [
                      "Look into listings and reported conversations",
                      "Remove content and suspend accounts",
                      "Answer lawful requests from the authorities",
                    ],
                  }}
                  no={{
                    title: "We cannot",
                    items: [
                      "Decide who owes whom money",
                      "Recover money or goods",
                      "Give one user another user’s private details",
                      "Make anyone keep to an agreement",
                    ],
                  }}
                />
                <PanelLinks links={[{ href: "/contact?topic=report", label: "Report a user" }]} />
              </Panel>
            </>
          ),
        },
        {
          id: "with-us",
          title: "A complaint about us",
          lead: "Tell us through the contact page and choose the complaint topic. You get a reference number, and the whole conversation is kept in one place.",
          body: (
            <>
              <TermsList>
                <li>Say what happened, when, and what you would like us to do.</li>
                <li>A member of our team reads it and replies in the same conversation.</li>
                <li>
                  If you are not satisfied, reply and ask us to look again. A resolved conversation
                  opens again when you reply.
                </li>
              </TermsList>
              <p>
                Signed-in members can follow their requests in the{" "}
                <Link href="/dashboard/support">support section of their dashboard</Link>. Without
                an account, you get a private link to yours.
              </p>
            </>
          ),
        },
        {
          id: "moderation",
          title: "A decision you disagree with",
          lead: "If we removed your listing or suspended your account, you can ask for another look.",
          body: (
            <p>
              Use the <Link href="/contact?topic=complaint">contact page</Link> and tell us anything
              we may have missed. We will reply with the outcome. You do not need to be able to sign
              in.
            </p>
          ),
        },
        {
          id: "legal-routes",
          title: "Going further",
          lead: "Using our complaints process does not stop you from taking legal action or contacting a regulator.",
          body: (
            <Panel statement="You keep every legal route that is open to you.">
              <PanelBand title="Which law applies">
                That is decided by the laws of the places involved. If you are a consumer, you keep
                the protection of the law where you live, and any right to bring a claim in your
                local courts.
              </PanelBand>
            </Panel>
          ),
        },
      ]}
    />
  );
}
