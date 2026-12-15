import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { ArrowRightIcon, SirenIcon } from "lucide-react";
import { SupportForm } from "@/components/support/support-form";
import { brand } from "@/config/brand.config";
import { pageMetadata } from "@/lib/seo";
import { isSupportCategory } from "@/lib/support";
import { getCurrentUser } from "@/server/auth";

export const metadata: Metadata = pageMetadata({
  title: `Contact ${brand.name}: questions, reports and complaints`,
  description:
    "Send our team a question about a listing, a payment or your account, report a listing, or make a complaint. You get a reference and can follow the reply online.",
  path: "/contact",
  branded: true,
});

const steps = [
  {
    title: "You send it",
    body: "You get a reference straight away, so nothing goes missing.",
  },
  {
    title: "A person reads it",
    body: "Our team sees everything you wrote and attached, and can look into it.",
  },
  {
    title: "You read the reply here",
    body: "The whole conversation stays in one place. Add to it whenever you need to.",
  },
];

const shortcuts = [
  { href: "/help", label: "Travel Help Centre", body: "Packing, customs, baggage and more" },
  { href: "/help#emergency-numbers", label: "Emergency numbers", body: "Checked, by country" },
  { href: "/safety", label: "Safety guidelines", body: "Before you agree to carry anything" },
  { href: "/legal", label: "Terms and policies", body: "Fees, refunds, rules and privacy" },
];

export default function ContactPage(props: PageProps<"/contact">) {
  return (
    <div className="bg-[#fbfaf7]">
      <section className="relative isolate overflow-hidden bg-navy-deep text-white">
        <div
          aria-hidden="true"
          className="absolute inset-0 -z-10 bg-[radial-gradient(52rem_30rem_at_82%_0%,rgba(56,163,224,0.28),transparent_65%),linear-gradient(180deg,var(--navy-deep),var(--navy))]"
        />
        <div className="mx-auto max-w-7xl px-4 pt-14 pb-40 sm:px-6 sm:pt-20 sm:pb-52 lg:px-8">
          <h1 className="max-w-4xl text-[clamp(2.9rem,7.5vw,6rem)] leading-[0.95] font-extrabold tracking-[-0.05em] text-balance">
            Tell us what’s going on.
          </h1>
          <div className="mt-7 flex flex-wrap items-end justify-between gap-x-12 gap-y-6">
            <p className="max-w-xl text-lg leading-8 text-white/80 sm:text-xl sm:leading-9">
              A question, a problem, a report or a complaint. Send it here and a person on our team
              will read it.
            </p>
            <Link
              href="/dashboard/support"
              className="group/mine inline-flex min-h-11 items-center gap-2 font-semibold text-white underline decoration-sky decoration-2 underline-offset-8 hover:text-sky"
            >
              See my requests
              <ArrowRightIcon
                aria-hidden="true"
                className="size-4 transition-transform group-hover/mine:translate-x-1"
              />
            </Link>
          </div>
        </div>
      </section>

      <div className="mx-auto -mt-28 grid max-w-7xl gap-12 px-4 pb-20 sm:-mt-36 sm:px-6 sm:pb-28 lg:grid-cols-[minmax(0,1fr)_19rem] lg:gap-14 lg:px-8">
        <section
          id="request"
          aria-label="Send a request"
          className="relative min-w-0 scroll-mt-24 rounded-[1.75rem] bg-white p-5 shadow-[0_40px_80px_-40px_rgba(7,20,40,0.45)] ring-1 ring-navy/8 sm:p-10"
        >
          {/* Older links point at these. */}
          <span id="support" />
          <span id="report" />
          <span id="outdated" />
          <Suspense fallback={<div className="min-h-[48rem]" aria-busy="true" />}>
            <Form searchParams={props.searchParams} />
          </Suspense>
        </section>

        <aside className="space-y-12 lg:pt-44">
          <div className="flex gap-3 border-l-4 border-destructive bg-white p-4 text-sm leading-6 text-navy">
            <SirenIcon aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-destructive" />
            <p>
              <strong>In danger now?</strong> Call the local emergency services directly. We can’t
              send help.{" "}
              <Link
                href="/help#emergency-numbers"
                className="font-semibold underline underline-offset-4"
              >
                Find the number
              </Link>
            </p>
          </div>

          <div>
            <h2 className="text-xl font-bold text-navy">What happens next</h2>
            <ol className="mt-5">
              {steps.map((s, i) => (
                <li key={s.title} className="relative flex gap-4 pb-7 last:pb-0">
                  {i < steps.length - 1 && (
                    <span
                      aria-hidden="true"
                      className="absolute top-5 bottom-0 left-[7px] border-l-2 border-dotted border-sky"
                    />
                  )}
                  <span
                    aria-hidden="true"
                    className="mt-1 size-4 shrink-0 rounded-full border-[3px] border-navy bg-[#fbfaf7]"
                  />
                  <div>
                    <p className="font-heading font-semibold text-navy">{s.title}</p>
                    <p className="mt-1 text-sm leading-6 text-navy/75">{s.body}</p>
                  </div>
                </li>
              ))}
            </ol>
          </div>

          <nav aria-label="Quick answers">
            <h2 className="text-xl font-bold text-navy">Might already be answered</h2>
            <ul className="mt-4 divide-y divide-navy/12 border-y border-navy/12">
              {shortcuts.map((s) => (
                <li key={s.href}>
                  <Link href={s.href} className="group/s flex items-center gap-3 py-3.5">
                    <span className="flex-1">
                      <span className="block font-semibold text-navy group-hover/s:text-sky-ink">
                        {s.label}
                      </span>
                      <span className="block text-sm text-navy/70">{s.body}</span>
                    </span>
                    <ArrowRightIcon
                      aria-hidden="true"
                      className="size-4 text-sky-ink transition-transform group-hover/s:translate-x-1"
                    />
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        </aside>
      </div>
    </div>
  );
}

async function Form({ searchParams }: Pick<PageProps<"/contact">, "searchParams">) {
  const [user, { topic }] = await Promise.all([getCurrentUser(), searchParams]);
  return (
    <SupportForm
      member={user && { name: user.name, email: user.email }}
      initialCategory={isSupportCategory(topic) ? topic : null}
    />
  );
}
