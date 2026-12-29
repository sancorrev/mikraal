"use client";

import { CircleAlert } from "lucide-react";
import { errorKey } from "@/lib/i18n";
import { useTexts } from "./Texts";

/** Why something that was asked did not end well, next to what asked for it. */
export function ProblemText({ problem }: { problem: unknown }) {
  const t = useTexts();
  if (problem === undefined) return null;
  return (
    <p role="alert" className="flex items-center gap-2">
      <CircleAlert aria-hidden="true" strokeWidth={1.75} className="size-icon-md shrink-0" />
      {t(errorKey(problem))}
    </p>
  );
}
