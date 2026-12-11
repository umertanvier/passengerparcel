import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { io } from "next/cache";
import { BellOffIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { getDb } from "@/db";
import { unsubscribeSecret } from "@/server/alerts";
import { getUnsubscribeSubject } from "@/server/alerts/service";
import { verifyUnsubscribe } from "@/server/alerts/tokens";
import { unsubscribeAction } from "./actions";

export const metadata: Metadata = { title: "Stop alert emails", robots: { index: false } };

/**
 * Linked from every alert email. Asks before unsubscribing, because some
 * email security scanners open links automatically.
 */
export default function UnsubscribePage(props: PageProps<"/alerts/unsubscribe">) {
  return (
    <div className="mx-auto w-full max-w-lg px-4 py-16 sm:px-6">
      <Suspense fallback={<p className="text-muted-foreground">Loading…</p>}>
        <Unsubscribe searchParams={props.searchParams} />
      </Suspense>
    </div>
  );
}

async function Unsubscribe({
  searchParams,
}: Pick<PageProps<"/alerts/unsubscribe">, "searchParams">) {
  const query = await searchParams;
  await io(); // reads the database: render per request
  const status = typeof query.status === "string" ? query.status : null;
  const token = typeof query.token === "string" ? query.token : "";

  if (status === "one" || status === "all") {
    return (
      <Card title={status === "all" ? "All alert emails stopped" : "Alert emails stopped"}>
        <p>
          {status === "all"
            ? "You won’t get any more saved-search alert emails."
            : "You won’t get any more emails for this saved search."}{" "}
          Your saved searches are kept. You can turn alerts back on any time from your account.
        </p>
        <Link href="/dashboard/alerts" className="font-medium text-sky-ink hover:underline">
          Manage alerts
        </Link>
      </Card>
    );
  }

  const target = token ? verifyUnsubscribe(unsubscribeSecret(), token) : null;
  const subject = target ? await getUnsubscribeSubject(getDb(), target) : null;
  if (!target || !subject) {
    return (
      <Card title="This link isn’t valid">
        <p>It may be incomplete. You can turn alerts off from your account instead.</p>
        <Link href="/dashboard/alerts" className="font-medium text-sky-ink hover:underline">
          Manage alerts
        </Link>
      </Card>
    );
  }

  return (
    <Card title="Stop alert emails?">
      <p>
        {subject.kind === "search"
          ? `Stop emails for your saved search “${subject.name}”?`
          : "Stop all saved-search alert emails?"}
      </p>
      <div className="grid gap-3">
        <form
          action={unsubscribeAction.bind(null, token, subject.kind === "search" ? "search" : "all")}
        >
          <Button type="submit" size="lg" className="h-11 w-full rounded-xl">
            {subject.kind === "search" ? "Stop these alerts" : "Stop all alerts"}
          </Button>
        </form>
        {subject.kind === "search" && (
          <form action={unsubscribeAction.bind(null, token, "all")}>
            <Button type="submit" variant="outline" size="lg" className="h-11 w-full rounded-xl">
              Stop all alert emails
            </Button>
          </form>
        )}
      </div>
    </Card>
  );
}

function Card({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="space-y-4 rounded-3xl border bg-white p-6 sm:p-8">
      <BellOffIcon className="size-8 text-sky" aria-hidden="true" />
      <h1 className="text-2xl font-bold text-navy">{title}</h1>
      <div className="space-y-4 text-muted-foreground">{children}</div>
    </div>
  );
}
