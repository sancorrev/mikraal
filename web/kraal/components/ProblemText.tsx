"use client";

import { CircleAlert } from "lucide-react";
import { errorKey } from "@/lib/i18n";
import { useTexts } from "./Texts";

/** Why something that was asked did not end well, next to what asked for it. */
export function ProblemText({ problem }: { problem: unknown }) {
  const t = useTexts();
  if (problem === undefined) return null;
  return (
    <p role="alert" className="flex items-start gap-2 text-attention-ink">
      <CircleAlert aria-hidden="true" strokeWidth={1.75} className="h-lh w-icon-md shrink-0 compact:w-icon-sm" />
      {t(errorKey(problem))}
    </p>
  );
}
