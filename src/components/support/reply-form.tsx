"use client";

import { useState } from "react";
import { LoaderIcon, SendIcon } from "lucide-react";
import { FilePicker, filesProblem } from "@/components/support/file-picker";
import { Button } from "@/components/ui/button";
import { SUPPORT_LIMITS } from "@/lib/support";
import { useAction } from "@/lib/use-action";
import type { SupportResult } from "@/server/support/service";

/** The customer's reply box, for members and for guests on their private link. */
export function ReplyForm({
  action,
  resolved,
}: {
  action: (fd: FormData) => Promise<SupportResult>;
  resolved: boolean;
}) {
  const [body, setBody] = useState("");
  const [files, setFiles] = useState<File[]>([]);
  const [error, setError] = useState<string>();
  const [sent, setSent] = useState(false);
  const [pending, start] = useAction(setError);

  function send(e: React.FormEvent) {
    e.preventDefault();
    setError(undefined);
    setSent(false);
    const problem = filesProblem(files);
    if (problem) return setError(problem);
    const fd = new FormData();
    fd.set("body", body);
    for (const f of files) fd.append("files", f);
    start(async () => {
      const res = await action(fd);
      if (!res.ok) return setError(res.error ?? "That didn’t go through. Please try again.");
      setBody("");
      setFiles([]);
      setSent(true);
    });
  }

  return (
    <form onSubmit={send} className="space-y-4 rounded-3xl border bg-white p-4 sm:p-6">
      <div className="space-y-1.5">
        <label htmlFor="support-reply" className="font-heading font-semibold text-navy">
          {resolved ? "Still need help? Reply to reopen this" : "Add a message"}
        </label>
        <textarea
          id="support-reply"
          rows={4}
          value={body}
          maxLength={SUPPORT_LIMITS.messageMax}
          onChange={(e) => setBody(e.target.value)}
          className="w-full rounded-xl border border-input bg-white px-3.5 py-2.5 text-[15px] leading-6 outline-none focus-visible:border-sky focus-visible:ring-3 focus-visible:ring-sky/25"
        />
      </div>
      <FilePicker files={files} onChange={setFiles} />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p aria-live="polite" className="text-sm font-medium text-emerald-800">
          {sent && "Message sent."}
        </p>
        <Button
          type="submit"
          size="lg"
          disabled={pending || !body.trim()}
          className="h-11 rounded-xl px-5"
        >
          {pending ? (
            <LoaderIcon className="animate-spin" aria-hidden="true" />
          ) : (
            <SendIcon aria-hidden="true" />
          )}
          Send message
        </Button>
      </div>
      {error && (
        <p role="alert" className="text-sm font-medium text-destructive">
          {error}
        </p>
      )}
    </form>
  );
}
