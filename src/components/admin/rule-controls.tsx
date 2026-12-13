"use client";

import { useState } from "react";
import { useAction } from "@/lib/use-action";
import { Button } from "@/components/ui/button";
import { deleteRiskRuleAction, setRiskRuleEnabledAction } from "@/app/admin/actions";

/** Turn a risk rule on or off, or delete it (with a confirmation step). */
export function RuleControls({ id, enabled }: { id: string; enabled: boolean }) {
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useAction(setError);
  const run = (fn: () => ReturnType<typeof deleteRiskRuleAction>) =>
    start(async () => {
      const res = await fn();
      setError(res.ok ? null : (res.formError ?? "Something went wrong."));
      setConfirming(false);
    });

  return (
    <div className="flex flex-wrap items-center gap-2">
      <Button
        size="sm"
        variant="outline"
        disabled={pending}
        onClick={() => run(() => setRiskRuleEnabledAction(id, !enabled))}
      >
        {enabled ? "Turn off" : "Turn on"}
      </Button>
      {confirming ? (
        <>
          <Button
            size="sm"
            variant="destructive"
            disabled={pending}
            onClick={() => run(() => deleteRiskRuleAction(id))}
          >
            Delete rule
          </Button>
          <Button size="sm" variant="ghost" disabled={pending} onClick={() => setConfirming(false)}>
            Keep
          </Button>
        </>
      ) : (
        <Button size="sm" variant="ghost" disabled={pending} onClick={() => setConfirming(true)}>
          Delete
        </Button>
      )}
      {error && (
        <span role="alert" className="text-xs text-destructive">
          {error}
        </span>
      )}
    </div>
  );
}
