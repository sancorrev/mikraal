"use client";

import { useCallback } from "react";
import { euros } from "@/lib/money";
import { control, payments } from "@/lib/payments";
import { nameOf } from "@/lib/payments/describe";
import { LENGTHS } from "@/lib/payments/fee-draft";
import type { PaymentDetail } from "@/lib/payments/types";
import { decide } from "@/lib/requests/overtaken";
import { useResource } from "@/lib/use-resource";
import { ReasonForm } from "../review/ReasonDialog";
import { ReviewDialog } from "../review/ReviewDialog";
import { ResourceView } from "../states/ResourceView";
import { useTexts, useTextsLocale } from "../Texts";
import { DialogTitle } from "../ui/dialog";

interface UndoPaidProps {
  /** The payment that was marked by mistake; without one, it is closed. */
  paymentId: string | undefined;
  onClose: () => void;
  onDone: (text: string) => void;
}

const CHANGED: ReadonlySet<string> = new Set(["payment-not-by-hand", "payment-has-refund"]);

/** Back to how it was, with its receipt void. It says which one: whoever undoes it has it in front. */
export function UndoPaid({ paymentId, onClose, onDone }: UndoPaidProps) {
  return (
    <ReviewDialog isOpen={paymentId !== undefined} onOpenChange={onClose}>
      {paymentId && <Undoing paymentId={paymentId} onDone={onDone} />}
    </ReviewDialog>
  );
}

function Undoing({ paymentId, onDone }: { paymentId: string; onDone: (text: string) => void }) {
  const t = useTexts();
  const [detail, reload] = useResource(useCallback((signal: AbortSignal) => payments.one(paymentId, signal), [paymentId]));
  if (detail.status !== "ready") {
    return (
      <>
        <DialogTitle>{t("payment.undo")}</DialogTitle>
        <ResourceView resource={detail} onRetry={reload}>{() => null}</ResourceView>
      </>
    );
  }
  return <Asking detail={detail.data} onDone={onDone} />;
}

function Asking({ detail: { payment, receipt }, onDone }: { detail: PaymentDetail; onDone: (text: string) => void }) {
  const t = useTexts();
  const locale = useTextsLocale();
  const isInParts = (payment.instalment?.of ?? 1) > 1;
  const done = t("control.undo.done");
  return (
    <ReasonForm
      title={t("control.undo.title", { amount: euros(payment.amountCents, locale), name: nameOf(payment.member) })}
      description={t(isInParts ? "control.undo.shared" : "control.undo.text", { receipt: receipt?.number ?? "" })}
      confirmLabel={t("payment.undo")}
      isReadByFamily={false}
      maxLength={LENGTHS.note}
      onConfirm={(reason) => decide(() => control.undo(payment.id, reason), async () => t("payments.changed"), CHANGED)}
      onDone={() => onDone(done)}
    />
  );
}
