import type { Metadata } from "next";
import Link from "next/link";
import { GuidePage, GuideTable, Source } from "@/components/guides/guide-page";
import { guides } from "@/content/guides";
import { pageMetadata } from "@/lib/seo";

const guide = guides.pakistanCustoms;
export const metadata: Metadata = pageMetadata(guide);

const RULES = "https://download1.fbr.gov.pk/SROs/2024129141213475172006sro666.pdf";
const STATEMENT = "https://fbr.gov.pk/press-release/174181";

export default function Page() {
  return (
    <GuidePage
      guide={guide}
      intro="After more than seven days abroad, Pakistani nationals can bring personal items duty-free, including one mobile phone. Goods brought to sell or make money get no allowance at all."
    >
      <p>
        The rules come from the Federal Board of Revenue’s{" "}
        <Source href={RULES}>Baggage Rules 2006 (SRO 666)</Source>. Rule numbers are given so you
        can check each point.
      </p>

      <h2>What Pakistani nationals can bring duty-free</h2>
      <GuideTable
        caption="Duty-free items for Pakistani nationals under the Baggage Rules 2006"
        head={["Item", "Allowance", "Rule"]}
        rows={[
          ["Clothes and personal items", "Your own clothing, accessories and toiletries", "3A"],
          ["Mobile phone", "One", "3A"],
          ["Wristwatch", "One", "3A"],
          ["Iron and hair dryer", "One of each", "3A"],
          ["Tobacco", "200 cigarettes, or 50 cigars, or 500 g of tobacco", "3A"],
          [
            "Laptop in use",
            "Allowed with its accessories, even after a stay of under seven days",
            "3A",
          ],
          [
            "Extra allowance",
            "Up to US$500 on your first visit in a year. Large appliances are excluded",
            "3B",
          ],
        ]}
      />
      <p>
        Foreign nationals and tourists have a separate list in Rule 6. It includes one mobile phone,
        one laptop or desktop for personal use, and an extra duty-free allowance of up to US$100.
      </p>

      <h2>How many phones can you take to Pakistan?</h2>
      <p>
        The Baggage Rules list <strong>one</strong> duty-free mobile phone per passenger. Some
        websites say five, but the rules themselves say one. Using a phone with a Pakistani SIM is a
        separate matter: it has to be registered with the Pakistan Telecommunication Authority, and
        tax may be due.
      </p>

      <h2>What “commercial quantity” means</h2>
      <p>
        Rule 2 describes it as goods brought in for trading or financial gain, rather than for
        personal use or as a gift. Those goods get no allowance (Rule 15). Customs releases them
        only after full duty and taxes, plus a fine of 30% of their value (Rule 17).
      </p>
      <p>
        You may have read about a US$1,200 limit on everything in your bags. The{" "}
        <Source href={STATEMENT}>Federal Board of Revenue said in December 2024</Source> that the
        figure came from a draft change about goods for trade, and doesn’t cover items for personal
        use or gifts.
      </p>

      <h2>If you’re carrying something for someone else</h2>
      <p>
        The rules are written around your own belongings and genuine gifts. They don’t say how
        customs treats an item you were paid to carry, so don’t assume it’s covered by your
        allowance. Declare it, say who it belongs to, and ask Pakistan Customs beforehand if it’s
        worth more than a small gift.
      </p>
      <ul>
        <li>Keep receipts and a list of what you’re carrying.</li>
        <li>Avoid several of the same new item, which can look like stock for sale.</li>
        <li>Never carry sealed packages. You answer for everything in your bags.</li>
        <li>
          Arms, ammunition and alcohol are among the goods the rules prohibit in baggage (Rule 16).
        </li>
      </ul>
      <p>
        Your airline has to allow it too. Read{" "}
        <Link href={guides.airlineRules.path}>
          what airlines say about carrying items for others
        </Link>
        .
      </p>
    </GuidePage>
  );
}
