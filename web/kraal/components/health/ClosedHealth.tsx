"use client";

import { LockKeyhole } from "lucide-react";
import type { ApiError } from "@/lib/api/errors";
import { ProblemText } from "../ProblemText";
import { useTexts } from "../Texts";
import { Button } from "../ui/button";

interface ClosedHealthProps {
  /** «Abrir el cambio». */
  openLabel: string;
  /** Opening it is what somebody came for, and not one more thing of the page. */
  isMain?: boolean;
  isOpening: boolean;
  /** Why the last attempt did not end well. It is only tried again by pressing. */
  problem: ApiError | undefined;
  onOpen: () => void;
}

/** In place of the health data until somebody asks for them, saying before what opening them means. */
export function ClosedHealth({ openLabel, isMain = false, isOpening, problem, onOpen }: ClosedHealthProps) {
  const t = useTexts();
  return (
    <div className="flex flex-col items-start gap-4 compact:gap-3">
      <p className="flex items-start gap-3 compact:gap-2">
        <LockKeyhole aria-hidden="true" strokeWidth={1.75} className="size-icon-md shrink-0 text-ink-soft" />
        {t("health.closed")}
      </p>
      <ProblemText problem={problem} />
      <Button variant={isMain ? "primary" : "quiet"} aria-disabled={isOpening} onClick={onOpen}>
        {isOpening ? t("common.busy") : openLabel}
      </Button>
    </div>
  );
}
