"use client";

import { Info } from "lucide-react";
import { useTexts } from "../Texts";
import { Button } from "../ui/button";

/** In place of the answers, when it already has one: how it ended and the way to go on. */
export function Resolved({ what, onContinue }: { what: string; onContinue: () => void }) {
  const t = useTexts();
  return (
    <div className="flex flex-col items-start gap-4 rounded-card bg-brand-soft p-5">
      <p className="flex items-start gap-3">
        <Info aria-hidden="true" strokeWidth={1.75} className="size-icon-md shrink-0" />
        {what}
      </p>
      <Button variant="plain" onClick={onContinue}>
        {t("review.continue")}
      </Button>
    </div>
  );
}
