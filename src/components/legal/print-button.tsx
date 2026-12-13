"use client";

import { PrinterIcon } from "lucide-react";

export function PrintButton() {
  return (
    <button
      type="button"
      onClick={() => window.print()}
      className="inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-white/85 transition-colors hover:text-sky print:hidden"
    >
      <PrinterIcon aria-hidden="true" className="size-4" />
      Print or save
    </button>
  );
}
