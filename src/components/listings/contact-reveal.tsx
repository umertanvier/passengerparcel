"use client";

import { useState } from "react";
import { useAction } from "@/lib/use-action";
import { ExternalLinkIcon, EyeIcon, LoaderIcon, ShieldCheckIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Turnstile, turnstileEnabled } from "@/components/auth/turnstile";
import { CONTACT_ICONS } from "@/components/listings/contact-method-icons";
import { revealContactAction } from "@/app/listings/[slug]/actions";
import { CONTACT_METHOD_LABELS, type ContactMethod } from "@/lib/listing-rules";
import type { RevealedContact } from "@/server/listings/contact";

const ACTION_LABEL: Record<ContactMethod, string> = {
  phone: "Call",
  email: "Send an email",
  messaging: "Send a message",
};

export function ContactReveal({
  listingId,
  routeLabel,
  methods,
  contactRole = "traveller",
}: {
  listingId: string;
  routeLabel: string;
  methods: ContactMethod[];
  /** Who posted it: a traveller with space, or a sender with a parcel request. */
  contactRole?: "traveller" | "sender";
}) {
  const sender = contactRole === "sender";
  const [contacts, setContacts] = useState<RevealedContact[] | null>(null);
  const [error, setError] = useState<string>();
  const [token, setToken] = useState<string | null>(null);
  const [resetKey, setResetKey] = useState(0);
  const [pending, startTransition] = useAction(setError);

  function reveal() {
    setError(undefined);
    startTransition(async () => {
      const res = await revealContactAction(listingId, routeLabel, token);
      if (res.ok) setContacts(res.contacts);
      else {
        setError(res.error);
        setResetKey((k) => k + 1);
      }
    });
  }

  if (contacts) {
    return (
      <div className="space-y-3" aria-live="polite">
        <ul className="space-y-2">
          {contacts.map((c) => {
            const Icon = CONTACT_ICONS[c.method];
            const external = c.href.startsWith("http");
            return (
              <li key={c.method}>
                <a
                  href={c.href}
                  target={external ? "_blank" : undefined}
                  rel={external ? "noopener noreferrer" : undefined}
                  className="flex items-center gap-3 rounded-xl border bg-white p-3 transition-colors hover:border-sky hover:bg-sky-mist/40"
                >
                  <span className="inline-flex size-9 shrink-0 items-center justify-center rounded-full bg-sky-mist text-navy">
                    <Icon className="size-4" aria-hidden="true" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-semibold text-navy">
                      {ACTION_LABEL[c.method]}
                    </span>
                    <span className="block truncate text-sm text-muted-foreground">
                      {c.display}
                    </span>
                  </span>
                  {external && (
                    <ExternalLinkIcon
                      className="size-4 text-muted-foreground"
                      aria-label="(opens in a new tab)"
                    />
                  )}
                </a>
              </li>
            );
          })}
        </ul>
        <p className="text-xs leading-5 text-muted-foreground">
          {sender
            ? "Agree everything directly with the sender. Inspect every item yourself before you agree, never accept anything sealed, and never pay in advance to someone you can’t verify."
            : "Agree everything directly with the traveller. Never hand over an item you haven’t let them inspect, and never pay in advance to someone you can’t verify."}
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <p className="text-sm text-muted-foreground">
        The {contactRole} can be contacted by{" "}
        {methods
          .map((m) => CONTACT_METHOD_LABELS[m])
          .join(", ")
          .replace(/, ([^,]*)$/, " or $1")}
        .
      </p>
      <Turnstile onToken={setToken} resetKey={resetKey} />
      <Button
        size="lg"
        className="h-11 w-full rounded-xl"
        onClick={reveal}
        disabled={pending || (turnstileEnabled && !token)}
      >
        {pending ? (
          <LoaderIcon className="size-4 animate-spin" aria-hidden="true" />
        ) : (
          <EyeIcon className="size-4" aria-hidden="true" />
        )}
        Show contact details
      </Button>
      {error && (
        <p role="alert" className="text-sm font-medium text-destructive">
          {error}
        </p>
      )}
      <p className="flex items-start gap-1.5 text-xs leading-5 text-muted-foreground">
        <ShieldCheckIcon className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
        Contact details are shown on request to protect {sender ? "members" : "travellers"} from
        spam.
      </p>
    </div>
  );
}
