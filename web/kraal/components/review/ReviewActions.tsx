"use client";

import { useTexts } from "../Texts";
import { Button } from "../ui/button";

interface ReviewActionsProps {
  onApprove: () => void;
  onAdjust?: () => void;
  onReject: () => void;
  /** Verb and object of the first one. Without it, «Aprobar cambio». */
  approveLabel?: string;
  /** One of them is on its way: none can be pressed again. */
  isBusy?: boolean;
}

/** The three answers to a change. The screen decides which ones the server allows. */
export function ReviewActions({ onApprove, onAdjust, onReject, approveLabel, isBusy = false }: ReviewActionsProps) {
  const t = useTexts();
  const unlessBusy = (action: () => void) => () => !isBusy && action();
  return (
    <div className="flex flex-col gap-2 tablet:flex-row tablet:flex-wrap">
      <Button variant="primary" size="lg" aria-disabled={isBusy} onClick={unlessBusy(onApprove)}>
        {isBusy ? t("common.busy") : (approveLabel ?? t("change.approve"))}
      </Button>
      {onAdjust && (
        <Button variant="secondary" size="lg" aria-disabled={isBusy} onClick={unlessBusy(onAdjust)}>
          {t("change.adjust")}
        </Button>
      )}
      <Button size="lg" aria-disabled={isBusy} onClick={unlessBusy(onReject)}>
        {t("change.reject")}
      </Button>
    </div>
  );
}
