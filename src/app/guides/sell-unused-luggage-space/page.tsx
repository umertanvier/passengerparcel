import type { Metadata } from "next";
import Link from "next/link";
import { GuidePage } from "@/components/guides/guide-page";
import { guides } from "@/content/guides";
import { pageMetadata } from "@/lib/seo";

const guide = guides.sellSpace;
export const metadata: Metadata = pageMetadata(guide);

export default function Page() {
  return (
    <GuidePage
      guide={guide}
      intro="Sometimes. It depends on your airline first, then on customs at both ends. Several large airlines don’t allow it, so check before you offer anything."
    >
      <h2>Start with your airline</h2>
      <p>
        Your ticket is a contract, and many airlines define baggage as your own property. Emirates,
        Air Arabia and KLM go further and tell passengers not to accept items from other people. See{" "}
        <Link href={guides.airlineRules.path}>what each airline says</Link>. If yours says no, don’t
        list space on that flight.
      </p>

      <h2>Then work out what you really have spare</h2>
      <ol>
        <li>
          Find the allowance on your e-ticket. It may be a total weight, or a number of bags with a
          limit for each.
        </li>
        <li>Pack your own things first and weigh every bag.</li>
        <li>Leave a few kilograms free for what you buy on the trip and for scale differences.</li>
        <li>Offer only what’s left, for that flight only.</li>
      </ol>

      <h2>Setting a price per kg</h2>
      <p>
        You choose your own asking price. Check what a courier or post would charge for the same
        weight, because that’s what people compare you with. The sum is simple: 5 kg offered at
        CA$18 per kg comes to CA$90, and only if someone takes all of it. Many listings fill partly
        or not at all, so don’t book a flight counting on the money.
      </p>
      <p>
        Publishing a listing can cost a one-off fee. It’s shown before you pay, and our{" "}
        <Link href="/legal/fees">fees page</Link> explains how it’s worked out and whether a free
        trial is running. Any money you receive may be taxable where you live.
      </p>

      <h2>Before you agree to carry anything</h2>
      <ul>
        <li>Open the item, check it and photograph it. Refuse anything sealed.</li>
        <li>Ask what it is, who it’s for and what it’s worth.</li>
        <li>
          Check customs rules at both ends. For Pakistan, start with our{" "}
          <Link href={guides.pakistanCustoms.path}>guide to the baggage rules</Link>.
        </li>
        <li>Say no to medicines, cash, batteries packed loose and anything you don’t recognise.</li>
        <li>Meet in a public place, and keep a written record of what you agreed.</li>
      </ul>

      <h2>How to list your space</h2>
      <p>
        Add your route, departure date, spare kilograms, price per kg and the last day you’ll take
        enquiries. Choose how people can contact you; your phone number and email stay private
        unless you decide to show them. The listing expires by itself after you depart. Here’s{" "}
        <Link href="/how-it-works">how it works, step by step</Link>, and here’s where to{" "}
        <Link href="/dashboard/listings/new">list your spare space</Link>.
      </p>
    </GuidePage>
  );
}
