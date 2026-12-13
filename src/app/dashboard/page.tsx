import Link from "next/link";
import { Suspense, type ReactNode } from "react";
import {
  BellRingIcon,
  CheckCircle2Icon,
  CircleDashedIcon,
  PlaneTakeoffIcon,
  type LucideIcon,
} from "lucide-react";
import { FormAlert } from "@/components/forms/form-field";
import { PageSkeleton } from "@/components/dashboard/page-skeleton";
import { ResendConfirmation } from "@/components/dashboard/resend-confirmation";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { requireUser } from "@/server/auth";
import { getListingDeps } from "@/server/listings";
import { listVerifiedPhones } from "@/server/phone/service";
import { isPhoneVerificationAvailable } from "@/server/phone";

export default function DashboardPage({ searchParams }: PageProps<"/dashboard">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Overview searchParams={searchParams} />
    </Suspense>
  );
}

async function Overview({ searchParams }: Pick<PageProps<"/dashboard">, "searchParams">) {
  const user = await requireUser("/dashboard");
  const [{ welcome, error: linkError }, phones] = await Promise.all([
    searchParams,
    listVerifiedPhones(getListingDeps(), user.id),
  ]);
  const phoneVerified = phones.length > 0;
  const showPhoneStep = phoneVerified || isPhoneVerificationAvailable();

  return (
    <div className="space-y-8">
      {welcome === "1" &&
        !linkError &&
        (user.emailVerified ? (
          <FormAlert tone="success">Your email is confirmed. Welcome to PassengerParcel!</FormAlert>
        ) : (
          <FormAlert tone="info">
            Welcome to PassengerParcel! We’ve emailed you a link to confirm your address. You’ll
            need it before you post a journey, save alerts or send messages.
          </FormAlert>
        ))}
      <div>
        <h1 className="text-3xl font-bold text-navy">Hello, {user.name}</h1>
        <p className="mt-1 text-muted-foreground">Here’s what you can do with your account.</p>
      </div>

      <section aria-labelledby="checklist" className="rounded-3xl border p-6">
        <h2 id="checklist" className="font-semibold text-navy">
          Account checklist
        </h2>
        <ul className="mt-4 space-y-3 text-sm">
          <ChecklistItem done label="Account created" />
          <ChecklistItem
            done={user.emailVerified}
            label="Email address confirmed"
            action={user.emailVerified ? undefined : <ResendConfirmation email={user.email} />}
          />
          {showPhoneStep && (
            <ChecklistItem
              done={phoneVerified}
              label="Phone number verified (optional, adds trust to your listings)"
              action={
                phoneVerified ? undefined : (
                  <Link
                    href="/dashboard/profile#phones"
                    className={cn(buttonVariants({ variant: "outline", size: "sm" }), "rounded-lg")}
                  >
                    Verify by text
                  </Link>
                )
              }
            />
          )}
        </ul>
      </section>

      <div className="grid gap-4 md:grid-cols-2">
        <FeatureCard
          icon={PlaneTakeoffIcon}
          title="Publish a journey"
          body="Create a listing with your route, date, capacity and price."
          note="Create a listing →"
          href="/dashboard/listings/new"
        />
        <FeatureCard
          icon={BellRingIcon}
          title="Saved searches & alerts"
          body="Get an email when a listing matches your route and dates."
          note="Manage alerts →"
          href="/dashboard/alerts"
        />
      </div>

      <p className="text-sm text-muted-foreground">
        Need help? Visit{" "}
        <Link href="/help" className="font-medium text-navy underline underline-offset-4">
          Travel Help
        </Link>{" "}
        or{" "}
        <Link href="/contact" className="font-medium text-navy underline underline-offset-4">
          contact us
        </Link>
        .
      </p>
    </div>
  );
}

function ChecklistItem({
  done,
  label,
  note,
  action,
}: {
  done: boolean;
  label: string;
  note?: string;
  action?: ReactNode;
}) {
  const Icon = done ? CheckCircle2Icon : CircleDashedIcon;
  return (
    <li className="flex items-start gap-3">
      <Icon
        className={cn("mt-px size-5 shrink-0", done ? "text-emerald-600" : "text-muted-foreground")}
        aria-hidden="true"
      />
      <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-3 gap-y-2">
        <span className={done ? "text-navy" : "text-muted-foreground"}>
          {label}
          <span className="sr-only">{done ? " (done)" : " (not done)"}</span>
        </span>
        {note && (
          <span className="rounded-full bg-muted px-2 py-0.5 text-xs text-muted-foreground">
            {note}
          </span>
        )}
        {action}
      </div>
    </li>
  );
}

function FeatureCard({
  icon: Icon,
  title,
  body,
  note,
  href,
}: {
  icon: LucideIcon;
  title: string;
  body: string;
  note: string;
  href?: string;
}) {
  return (
    <div className="rounded-3xl border bg-card p-6">
      <div className="mb-4 inline-flex size-11 items-center justify-center rounded-xl bg-sky-mist text-navy">
        <Icon className="size-5" aria-hidden="true" />
      </div>
      <h2 className="font-semibold text-navy">{title}</h2>
      <p className="mt-1 text-sm leading-6 text-muted-foreground">{body}</p>
      {href ? (
        <Link
          href={href}
          className="mt-4 inline-block text-sm font-semibold text-sky-ink hover:underline"
        >
          {note}
        </Link>
      ) : (
        <p className="mt-4 text-xs font-medium text-sky-ink">{note}</p>
      )}
    </div>
  );
}
