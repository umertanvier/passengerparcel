import { FlaskConicalIcon } from "lucide-react";

/** Marks demo data so it can never be mistaken for a real listing (spec §5.3). */
export function SampleBadge() {
  return (
    <span className="inline-flex items-center gap-1 rounded-full border border-dashed border-amber-400 bg-amber-50 px-2 py-0.5 text-xs font-semibold text-amber-900">
      <FlaskConicalIcon className="size-3" aria-hidden="true" /> Sample listing
    </span>
  );
}
