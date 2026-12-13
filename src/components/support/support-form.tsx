"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowRightIcon,
  CircleHelpIcon,
  CreditCardIcon,
  FlagIcon,
  LoaderIcon,
  LockKeyholeIcon,
  LuggageIcon,
  type LucideIcon,
  MegaphoneIcon,
  PencilLineIcon,
  UserRoundIcon,
  WrenchIcon,
} from "lucide-react";
import { createTicketAction } from "@/app/contact/actions";
import { Turnstile, turnstileEnabled } from "@/components/auth/turnstile";
import { FormAlert, FormField } from "@/components/forms/form-field";
import { FilePicker, filesProblem } from "@/components/support/file-picker";
import { Button } from "@/components/ui/button";
import { SUPPORT_CATEGORIES, SUPPORT_LIMITS, type SupportCategory } from "@/lib/support";
import { useAction } from "@/lib/use-action";
import { cn } from "@/lib/utils";

const icons: Record<SupportCategory, LucideIcon> = {
  question: CircleHelpIcon,
  account: UserRoundIcon,
  listing: LuggageIcon,
  payment: CreditCardIcon,
  report: FlagIcon,
  complaint: MegaphoneIcon,
  technical: WrenchIcon,
  travel_help: PencilLineIcon,
  privacy: LockKeyholeIcon,
};

/** What to include, so we can act on it without a round of questions first. */
const PROMPTS: Record<SupportCategory, string> = {
  question: "Tell us what you’d like to know.",
  account: "Tell us what happens when you try, and any message you see. Never send your password.",
  listing: "Include the listing’s link or its route and date.",
  payment: "Include the date and amount. Never send full card details.",
  report:
    "Include the listing’s link or the person’s name on PassengerParcel, what happened and when. Screenshots help.",
  complaint: "Tell us what went wrong, when, and what you’d like us to do about it.",
  technical: "Tell us which page you were on, what you did and what happened. A screenshot helps.",
  travel_help:
    "Tell us which country or page, what’s wrong, and where you found the right details.",
  privacy: "Tell us what you’d like us to do with your data. We may need to check it’s you first.",
};

type Errors = Record<string, string>;

export function SupportForm({
  member,
  initialCategory,
}: {
  member: { name: string; email: string } | null;
  initialCategory: SupportCategory | null;
}) {
  const router = useRouter();
  const form = useRef<HTMLFormElement>(null);
  const [category, setCategory] = useState<SupportCategory | null>(initialCategory);
  const [files, setFiles] = useState<File[]>([]);
  const [message, setMessage] = useState("");
  const [errors, setErrors] = useState<Errors>({});
  const [formError, setFormError] = useState<string>();
  const [token, setToken] = useState<string | null>(null);
  const [resetKey, setResetKey] = useState(0);
  const [sent, setSent] = useState(false);
  const [pending, start] = useAction(setFormError);

  function showErrors(next: Errors) {
    setErrors(next);
    requestAnimationFrame(() =>
      form.current?.querySelector<HTMLElement>('[aria-invalid="true"], [data-invalid]')?.focus(),
    );
  }

  function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setFormError(undefined);
    const fd = new FormData(e.currentTarget);
    if (!category) return showErrors({ category: "Choose what this is about." });
    const problem = filesProblem(files);
    if (problem) return showErrors({ files: problem });
    setErrors({});
    for (const f of files) fd.append("files", f);
    fd.set("as", member ? "member" : "guest");
    if (token) fd.set("turnstile", token);
    start(async () => {
      const res = await createTicketAction(fd);
      if (!res.ok) {
        setResetKey((k) => k + 1);
        setToken(null);
        setFormError(res.error);
        return showErrors(res.fieldErrors ?? {});
      }
      setSent(true);
      router.push(`${res.href}?sent=1`);
    });
  }

  const busy = pending || sent;

  return (
    <form ref={form} onSubmit={submit} noValidate className="space-y-10">
      <fieldset>
        <legend className="text-2xl font-bold tracking-[-0.025em] text-navy sm:text-3xl">
          What’s it about?
        </legend>
        <div className="mt-6 grid gap-2.5 sm:grid-cols-2 xl:grid-cols-3">
          {SUPPORT_CATEGORIES.map((c, i) => {
            const Icon = icons[c.id];
            const on = category === c.id;
            return (
              <label
                key={c.id}
                className={cn(
                  "group/c relative flex cursor-pointer items-start gap-3.5 rounded-2xl border p-4 transition-[background-color,border-color,box-shadow] duration-200 has-focus-visible:ring-3 has-focus-visible:ring-sky/50",
                  on
                    ? "border-navy bg-navy text-white shadow-[0_16px_32px_-18px_rgba(7,20,40,0.8)]"
                    : "border-navy/15 text-navy hover:border-sky hover:bg-sky-mist/70",
                )}
              >
                <input
                  type="radio"
                  name="category"
                  value={c.id}
                  checked={on}
                  onChange={() => {
                    setCategory(c.id);
                    setErrors((all) => ({ ...all, category: "" }));
                  }}
                  className="sr-only"
                  data-invalid={errors.category && i === 0 ? "" : undefined}
                  aria-describedby={errors.category ? "category-error" : undefined}
                />
                <Icon
                  aria-hidden="true"
                  className={cn("mt-0.5 size-5 shrink-0", on ? "text-sky" : "text-sky-ink")}
                />
                <span>
                  <span className="block font-heading leading-5 font-semibold">{c.label}</span>
                  <span
                    className={cn(
                      "mt-1 block text-sm leading-5",
                      on ? "text-white/80" : "text-navy/70",
                    )}
                  >
                    {c.description}
                  </span>
                </span>
              </label>
            );
          })}
        </div>
        {errors.category && (
          <p id="category-error" role="alert" className="mt-3 text-sm font-medium text-destructive">
            {errors.category}
          </p>
        )}
      </fieldset>

      <div className="space-y-6">
        <h2 className="text-2xl font-bold tracking-[-0.025em] text-navy sm:text-3xl">
          Give us the details
        </h2>

        {member ? (
          <p className="flex items-center gap-3 rounded-2xl bg-sky-mist px-4 py-3 text-sm leading-6 text-navy">
            <UserRoundIcon aria-hidden="true" className="size-5 shrink-0 text-sky-ink" />
            <span className="min-w-0 break-words">
              Sending as <strong>{member.name}</strong> ({member.email})
            </span>
          </p>
        ) : (
          <>
            <p className="rounded-2xl bg-sky-mist px-4 py-3 text-sm leading-6 text-navy">
              <Link
                href={`/sign-in?next=${encodeURIComponent(category ? `/contact?topic=${category}` : "/contact")}`}
                className="font-semibold underline underline-offset-4"
              >
                Sign in
              </Link>{" "}
              if you can, so your request stays in your account. If you can’t, carry on and we’ll
              give you a private link to our reply.
            </p>
            <div className="grid gap-5 sm:grid-cols-2">
              <FormField
                label="Your name"
                name="name"
                autoComplete="name"
                maxLength={80}
                error={errors.name}
              />
              <FormField
                label="Your email"
                name="email"
                type="email"
                autoComplete="email"
                maxLength={254}
                error={errors.email}
              />
            </div>
          </>
        )}

        <FormField
          label="Subject"
          name="subject"
          maxLength={SUPPORT_LIMITS.subjectMax}
          error={errors.subject}
        />

        <div className="space-y-1.5">
          <label htmlFor="support-message" className="text-sm font-medium text-navy">
            Message
          </label>
          <textarea
            id="support-message"
            name="message"
            rows={7}
            value={message}
            maxLength={SUPPORT_LIMITS.messageMax}
            onChange={(e) => setMessage(e.target.value)}
            aria-invalid={errors.message ? true : undefined}
            aria-describedby={`support-message-hint${errors.message ? " support-message-error" : ""}`}
            className="w-full rounded-xl border border-input bg-white px-3.5 py-3 text-[15px] leading-6 shadow-xs outline-none focus-visible:border-sky focus-visible:ring-3 focus-visible:ring-sky/25 aria-invalid:border-destructive"
          />
          <p id="support-message-hint" className="text-sm leading-6 text-muted-foreground">
            {category ? PROMPTS[category] : "Tell us what happened and what you need."}
            {message.length > SUPPORT_LIMITS.messageMax - 500 &&
              ` ${SUPPORT_LIMITS.messageMax - message.length} characters left.`}
          </p>
          {errors.message && (
            <p id="support-message-error" className="text-xs font-medium text-destructive">
              {errors.message}
            </p>
          )}
        </div>

        <FilePicker files={files} onChange={setFiles} error={errors.files} />

        {!member && <Turnstile onToken={setToken} resetKey={resetKey} />}
        {formError && <FormAlert>{formError}</FormAlert>}

        <div className="flex flex-col gap-5 border-t border-navy/12 pt-6 sm:flex-row sm:items-center sm:justify-between">
          <p className="max-w-sm text-sm leading-6 text-muted-foreground">
            We use this to answer you and look into the issue. See our{" "}
            <Link href="/legal/privacy" className="font-medium text-navy underline">
              Privacy Policy
            </Link>
            .
          </p>
          <Button
            type="submit"
            size="lg"
            disabled={busy || (!member && turnstileEnabled && !token)}
            className="h-13 rounded-xl px-7 text-base"
          >
            {busy ? (
              <>
                <LoaderIcon className="animate-spin" aria-hidden="true" /> Sending…
              </>
            ) : (
              <>
                Send request <ArrowRightIcon aria-hidden="true" />
              </>
            )}
          </Button>
        </div>
      </div>
    </form>
  );
}
