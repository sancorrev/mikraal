"use client";

import { useTexts } from "../Texts";

/** The outline of what is coming. Nothing spins; the word is there for everyone. */
export function LoadingState({ rows = 4 }: { rows?: number }) {
  const t = useTexts();
  return (
    <div data-slot="loading-state" className="flex flex-col gap-3 compact:gap-2">
      <p role="status" className="text-small text-ink-soft">
        {t("common.loading")}
      </p>
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} aria-hidden="true" className="h-row rounded-control bg-muted-strong compact:h-control" />
      ))}
    </div>
  );
}
