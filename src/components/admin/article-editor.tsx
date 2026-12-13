"use client";

import { useId, useState } from "react";
import { useAction } from "@/lib/use-action";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import type { SaveResult } from "@/app/admin/help/actions";
import { HelpMarkdown } from "@/components/help/help-markdown";
import { slugify } from "@/lib/help";
import { fieldClass } from "./action-form";
import { showToast } from "./toaster";

export type ArticleValues = {
  slug: string;
  title: string;
  summary: string;
  body: string;
  sortOrder: number;
  status: "draft" | "published";
};

/** Write or edit a Travel Help article, with a live preview of the page. */
export function ArticleEditor({
  initial,
  action,
}: {
  initial?: ArticleValues;
  action: (fd: FormData) => Promise<SaveResult>;
}) {
  const id = useId();
  const router = useRouter();
  const [result, setResult] = useState<SaveResult | null>(null);
  const [pending, start] = useAction((formError) => setResult({ ok: false, formError }));
  const [title, setTitle] = useState(initial?.title ?? "");
  const [slug, setSlug] = useState(initial?.slug ?? "");
  const [slugEdited, setSlugEdited] = useState(Boolean(initial));
  const [body, setBody] = useState(initial?.body ?? "");
  const errors = result && !result.ok ? result : null;
  const err = (k: string) => errors?.fieldErrors?.[k];
  const published = initial?.status === "published";

  const label = (name: string, text: string) => (
    <label htmlFor={`${id}-${name}`} className="text-xs font-medium text-navy">
      {text}
    </label>
  );
  const error = (name: string) =>
    err(name) ? <p className="text-xs text-destructive">{err(name)}</p> : null;

  return (
    <form
      className="space-y-5"
      onSubmit={(e) => {
        e.preventDefault();
        const fd = new FormData(e.currentTarget);
        start(async () => {
          const res = await action(fd);
          setResult(res);
          if (res.ok) {
            showToast(res.message);
            if (!initial) router.replace(`/admin/help/articles/${res.id}`);
          }
        });
      }}
    >
      <div className="grid gap-4 sm:grid-cols-[2fr_1fr]">
        <div className="space-y-1">
          {label("title", "Title")}
          <input
            id={`${id}-title`}
            name="title"
            required
            maxLength={100}
            value={title}
            onChange={(e) => {
              setTitle(e.target.value);
              if (!slugEdited) setSlug(slugify(e.target.value));
            }}
            aria-invalid={err("title") ? true : undefined}
            className={fieldClass}
          />
          {error("title")}
        </div>
        <div className="space-y-1">
          {label("slug", "Address")}
          <div className="flex items-center gap-1 text-sm text-muted-foreground">
            /help/
            <input
              id={`${id}-slug`}
              name="slug"
              required
              maxLength={60}
              value={slug}
              onChange={(e) => {
                setSlug(e.target.value);
                setSlugEdited(true);
              }}
              aria-invalid={err("slug") ? true : undefined}
              className={fieldClass}
            />
          </div>
          {error("slug")}
          {published && slug !== initial?.slug && !err("slug") && (
            <p className="text-xs text-amber-800">
              Changing the address breaks links people have saved.
            </p>
          )}
        </div>
      </div>
      <div className="grid gap-4 sm:grid-cols-[2fr_1fr]">
        <div className="space-y-1">
          {label("summary", "One-line summary (shown on the Help Centre and in search results)")}
          <input
            id={`${id}-summary`}
            name="summary"
            required
            maxLength={200}
            defaultValue={initial?.summary}
            aria-invalid={err("summary") ? true : undefined}
            className={fieldClass}
          />
          {error("summary")}
        </div>
        <div className="space-y-1">
          {label("sortOrder", "Order (lower shows first)")}
          <input
            id={`${id}-sortOrder`}
            name="sortOrder"
            type="number"
            min={0}
            max={999}
            defaultValue={initial?.sortOrder ?? 100}
            className={fieldClass}
          />
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <div className="space-y-1">
          {label("body", "Article")}
          <textarea
            id={`${id}-body`}
            name="body"
            required
            rows={22}
            value={body}
            onChange={(e) => setBody(e.target.value)}
            aria-invalid={err("body") ? true : undefined}
            className={`${fieldClass} font-mono text-[13px] leading-6`}
          />
          {error("body")}
          <p className="text-xs leading-5 text-muted-foreground">
            <code>## Heading</code> · <code>- bullet</code> · <code>1. numbered</code> ·{" "}
            <code>&gt; important note</code> · <code>**bold**</code> ·{" "}
            <code>[link text](https://…)</code> or <code>[text](/help/…)</code>. Blank line = new
            paragraph. Links must be https.
          </p>
        </div>
        <div className="space-y-1">
          <p className="text-xs font-medium text-navy">Preview</p>
          <div className="max-h-[560px] overflow-y-auto rounded-2xl border bg-white p-5">
            <h2 className="mb-4 text-2xl font-bold text-navy">{title || "Untitled"}</h2>
            <HelpMarkdown source={body} />
          </div>
        </div>
      </div>

      <div className="space-y-1 rounded-xl border border-sky/30 bg-white p-3">
        <label className="flex items-start gap-2 text-sm text-navy">
          <input type="checkbox" name="checked" className="mt-1" />
          <span>
            I’ve checked this article is accurate and contains only general guidance.{" "}
            <span className="text-muted-foreground">
              {published
                ? "Required to save changes to a published article."
                : "Tick to publish it now; leave it unticked to save a draft."}
            </span>
          </span>
        </label>
        {error("checked")}
      </div>
      {errors?.formError && (
        <p role="alert" className="text-sm text-destructive">
          {errors.formError}
        </p>
      )}
      <Button type="submit" disabled={pending}>
        {pending ? "Saving…" : "Save article"}
      </Button>
    </form>
  );
}
