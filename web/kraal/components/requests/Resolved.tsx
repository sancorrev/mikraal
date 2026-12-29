"use client";

import { Notice } from "../Notice";
import { useTexts } from "../Texts";
import { Button } from "../ui/button";

/** In place of the answers, when it already has one: how it ended and the way to go on. */
export function Resolved({ what, onContinue }: { what: string; onContinue: () => void }) {
  const t = useTexts();
  return (
    <Notice
      action={
        <Button size="sm" onClick={onContinue}>
          {t("review.continue")}
        </Button>
      }
    >
      <p>{what}</p>
    </Notice>
  );
}
