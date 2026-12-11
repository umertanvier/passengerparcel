import type { ReactNode } from "react";

/** Compact navy header band used at the top of content pages. */
export function PageHero({
  eyebrow,
  title,
  description,
  children,
}: {
  eyebrow?: string;
  title: string;
  description?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <div className="relative overflow-hidden bg-navy text-white">
      <div
        aria-hidden="true"
        className="absolute inset-0 bg-[radial-gradient(ellipse_at_top_right,rgba(56,163,224,0.28),transparent_60%)]"
      />
      <div className="relative mx-auto max-w-7xl px-4 py-14 sm:px-6 sm:py-20 lg:px-8">
        {eyebrow && (
          <p className="mb-3 text-sm font-semibold tracking-wide text-sky uppercase">{eyebrow}</p>
        )}
        <h1 className="max-w-3xl text-4xl font-bold sm:text-5xl">{title}</h1>
        {description && (
          <p className="mt-5 max-w-2xl text-lg leading-8 text-white/75">{description}</p>
        )}
        {children}
      </div>
    </div>
  );
}

/** Readable long-form text container (policies, guides). */
export function Prose({ children }: { children: ReactNode }) {
  return (
    <div className="prose max-w-3xl prose-slate prose-headings:font-heading prose-headings:text-navy prose-a:text-navy prose-a:decoration-sky prose-a:underline-offset-4">
      {children}
    </div>
  );
}
