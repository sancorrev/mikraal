"use client";

import { Info } from "lucide-react";

/** Something to know before deciding, said apart from the rest. */
export function Notice({ children }: { children: React.ReactNode }) {
  return (
    <p className="flex items-start gap-3 rounded-card bg-brand-soft p-4">
      <Info aria-hidden="true" strokeWidth={1.75} className="size-icon-md shrink-0" />
      {children}
    </p>
  );
}
