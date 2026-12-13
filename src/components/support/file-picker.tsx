"use client";

import { useId, useRef } from "react";
import { PaperclipIcon, XIcon } from "lucide-react";
import { ATTACHMENT_ACCEPT, ATTACHMENT_HINT, formatBytes, SUPPORT_LIMITS } from "@/lib/support";

/** Why these files can't be sent, or null. The server checks again, by content. */
export function filesProblem(files: File[]): string | null {
  if (files.length > SUPPORT_LIMITS.files) return `Attach up to ${SUPPORT_LIMITS.files} files.`;
  if (files.some((f) => f.type && !ATTACHMENT_ACCEPT.split(",").includes(f.type)))
    return "Only PNG, JPG, WebP and PDF files can be attached.";
  if (files.reduce((n, f) => n + f.size, 0) > SUPPORT_LIMITS.totalBytes)
    return "The files are too big. Keep them under 4 MB in total.";
  return null;
}

export function FilePicker({
  files,
  onChange,
  error,
}: {
  files: File[];
  onChange: (files: File[]) => void;
  error?: string;
}) {
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  return (
    <div className="space-y-2">
      <input
        ref={input}
        id={id}
        type="file"
        multiple
        accept={ATTACHMENT_ACCEPT}
        aria-describedby={`${id}-hint${error ? ` ${id}-error` : ""}`}
        className="peer sr-only"
        onChange={(e) => {
          onChange([...files, ...Array.from(e.target.files ?? [])]);
          e.target.value = ""; // so the same file can be chosen again after removing it
        }}
      />
      <label
        htmlFor={id}
        className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-xl border border-dashed border-navy/30 px-4 text-sm font-semibold text-navy transition-colors peer-focus-visible:ring-3 peer-focus-visible:ring-sky/40 hover:border-sky hover:bg-sky-mist"
      >
        <PaperclipIcon aria-hidden="true" className="size-4 text-sky-ink" />
        Attach files <span className="font-normal text-muted-foreground">(optional)</span>
      </label>
      <p id={`${id}-hint`} className="text-xs text-muted-foreground">
        {ATTACHMENT_HINT}
      </p>
      {files.length > 0 && (
        <ul className="space-y-1.5">
          {files.map((f, i) => (
            <li
              key={`${f.name}-${i}`}
              className="flex items-center gap-3 rounded-xl border bg-white py-1 pr-1 pl-3 text-sm"
            >
              <span className="min-w-0 flex-1 truncate text-navy">{f.name}</span>
              <span className="text-xs text-muted-foreground">{formatBytes(f.size)}</span>
              <button
                type="button"
                onClick={() => onChange(files.filter((_, j) => j !== i))}
                className="grid size-9 place-items-center rounded-lg text-muted-foreground hover:bg-muted hover:text-navy"
                aria-label={`Remove ${f.name}`}
              >
                <XIcon className="size-4" aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      )}
      {error && (
        <p id={`${id}-error`} role="alert" className="text-sm font-medium text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}
