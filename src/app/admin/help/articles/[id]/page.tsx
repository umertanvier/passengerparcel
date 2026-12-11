import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { io } from "next/cache";
import { PageSkeleton } from "@/components/dashboard/page-skeleton";
import { ActionForm } from "@/components/admin/action-form";
import { ArticleEditor } from "@/components/admin/article-editor";
import { PageHeader, Pill, dateOnly } from "@/components/admin/ui";
import { getDb } from "@/db";
import { requireStaff } from "@/server/admin/guard";
import { getArticleForStaff } from "@/server/help/service";
import {
  confirmEntryAction,
  deleteEntryAction,
  saveArticleAction,
  unpublishEntryAction,
} from "../../actions";

export const metadata: Metadata = { title: "Edit article" };

export default function ArticlePage(props: PageProps<"/admin/help/articles/[id]">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Editor params={props.params} />
    </Suspense>
  );
}

async function Editor({ params }: { params: PageProps<"/admin/help/articles/[id]">["params"] }) {
  const { id } = await params;
  await requireStaff(`/admin/help/articles/${id}`, "help:edit");
  await io();
  const article = id === "new" ? null : await getArticleForStaff(getDb(), id);
  if (id !== "new" && !article) notFound();

  return (
    <div className="space-y-8">
      <Link href="/admin/help#articles" className="text-sm text-muted-foreground hover:text-navy">
        ← Travel Help
      </Link>
      <PageHeader
        title={article ? article.title : "New article"}
        description={
          article ? (
            <>
              {article.status === "published" ? (
                <Pill tone="ok">Published</Pill>
              ) : (
                <Pill tone="warn">Draft: not public</Pill>
              )}{" "}
              Updated {dateOnly.format(article.updatedAt)}
              {article.lastReviewedAt
                ? ` · checked ${dateOnly.format(article.lastReviewedAt)}${article.reviewedBy ? ` by ${article.reviewedBy}` : ""}`
                : " · never checked"}
            </>
          ) : (
            "General guidance only. Phone numbers and country rules belong in numbers and links, where each has a source and review date."
          )
        }
      >
        {article?.status === "published" && (
          <Link href={`/help/${article.slug}`} className="text-sm font-medium text-navy underline">
            View public page
          </Link>
        )}
      </PageHeader>

      {article && (
        <div className="flex flex-wrap items-start gap-2">
          {article.status === "published" && (
            <ActionForm
              label="Still correct"
              action={confirmEntryAction.bind(null, "article", article.id)}
              reason="none"
              submitLabel="Record review"
              description="Re-read the article and confirm it’s still accurate."
            >
              <label className="flex items-start gap-2 text-sm text-navy">
                <input type="checkbox" name="checked" className="mt-1" />
                I’ve re-read this article today and it’s still accurate.
              </label>
            </ActionForm>
          )}
          {article.status === "published" && (
            <ActionForm
              label="Unpublish"
              action={unpublishEntryAction.bind(null, "article", article.id)}
            />
          )}
          <ActionForm
            label="Delete"
            variant="ghost"
            action={deleteEntryAction.bind(null, "article", article.id)}
            description="This can’t be undone. The audit log keeps a record."
          />
        </div>
      )}

      <ArticleEditor
        initial={article ?? undefined}
        action={saveArticleAction.bind(null, article?.id ?? null)}
      />
    </div>
  );
}
