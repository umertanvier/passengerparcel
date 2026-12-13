"use client";

import { useState } from "react";
import { useAction } from "@/lib/use-action";
import { BadgeCheckIcon, LoaderIcon, PlusIcon, Trash2Icon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { PhoneVerificationUnavailable, PhoneVerify } from "@/components/phone/phone-verify";
import { removePhoneAction } from "@/app/dashboard/phone-actions";
import { useRouter } from "next/navigation";

type Phone = { id: string; display: string; verifiedAt: string };

/** Lists the member's verified numbers, with add and remove. */
export function VerifiedPhones({
  phones,
  canVerify = true,
}: {
  phones: Phone[];
  /** False when new numbers can't be verified (production without Twilio). */
  canVerify?: boolean;
}) {
  const router = useRouter();
  const [adding, setAdding] = useState(false);
  const [value, setValue] = useState("");
  const [removing, setRemoving] = useState<string | null>(null);
  const [error, setError] = useState<string>();
  const [, start] = useAction((message) => {
    setRemoving(null);
    setError(message);
  });

  function remove(id: string) {
    setError(undefined);
    setRemoving(id);
    start(async () => {
      await removePhoneAction(id);
      setRemoving(null);
    });
  }

  return (
    <div className="space-y-4">
      {phones.length === 0 ? (
        <p className="text-sm text-muted-foreground">No verified numbers yet.</p>
      ) : (
        <ul className="divide-y rounded-xl border">
          {phones.map((p) => (
            <li key={p.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
              <BadgeCheckIcon className="size-4 text-emerald-700" aria-hidden="true" />
              <span className="font-medium text-navy">{p.display}</span>
              <span className="text-sm text-muted-foreground">Verified {p.verifiedAt}</span>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="ml-auto"
                onClick={() => remove(p.id)}
                disabled={removing === p.id}
                aria-label={`Remove ${p.display}`}
              >
                {removing === p.id ? (
                  <LoaderIcon className="size-4 animate-spin" aria-hidden="true" />
                ) : (
                  <Trash2Icon className="size-4" aria-hidden="true" />
                )}
                Remove
              </Button>
            </li>
          ))}
        </ul>
      )}
      {error && (
        <p role="alert" className="text-sm font-medium text-destructive">
          {error}
        </p>
      )}
      {!canVerify ? (
        <PhoneVerificationUnavailable />
      ) : adding ? (
        <div className="space-y-3 rounded-xl border p-4">
          <label className="grid gap-1.5 text-sm font-medium text-navy">
            Mobile number with country code
            <input
              type="tel"
              autoComplete="tel"
              value={value}
              placeholder="+44 7911 123456"
              onChange={(e) => setValue(e.target.value)}
              className="h-11 rounded-xl border border-input bg-white px-3.5 text-[15px] outline-none focus-visible:border-sky focus-visible:ring-3 focus-visible:ring-sky/25"
            />
          </label>
          <PhoneVerify
            phone={value}
            verified={false}
            onVerified={() => {
              setAdding(false);
              setValue("");
              router.refresh();
            }}
          />
        </div>
      ) : (
        <Button
          type="button"
          variant="outline"
          onClick={() => setAdding(true)}
          className="rounded-xl"
        >
          <PlusIcon className="size-4" aria-hidden="true" /> Verify a number
        </Button>
      )}
      <p className="text-xs leading-5 text-muted-foreground">
        Removing a number doesn’t change listings that already show it, but you’ll need to verify it
        again before adding it to another listing.
      </p>
    </div>
  );
}
