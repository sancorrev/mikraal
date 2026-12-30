import { euros } from "@/lib/money";
import { payments } from "@/lib/payments";
import { nameOf } from "@/lib/payments/describe";
import type { Payment, RefundOutcome } from "@/lib/payments/types";
import { decide } from "@/lib/requests/overtaken";
import { DecisionForm } from "../review/DecisionForm";
import { useTexts, useTextsLocale } from "../Texts";

interface DecidingProps {
  payment: Payment;
  /** What has just been done. */
  onDone: (text: string) => void;
  /** It is no longer how it was on screen. */
  onOvertaken: () => void;
}

const CHANGED: ReadonlySet<string> = new Set(["payment-not-open", "refund-not-due"]);

export function CancelPayment({ payment: { id, kind, amountCents, member }, onDone, onOvertaken }: DecidingProps) {
  const t = useTexts();
  const locale = useTextsLocale();
  return (
    <DecisionForm
      title={t("payment.cancel.title", { amount: euros(amountCents, locale), name: nameOf(member) })}
      description={t(kind === "activity" ? "payment.cancel.activity" : "payment.cancel.text")}
      confirmLabel={t("payment.cancel")}
      backLabel={t("payment.cancel.back")}
      onConfirm={() => decide(() => payments.cancel(id), async () => t("payments.changed"), CHANGED)}
      onDone={() => onDone(t("payment.cancel.done"))}
      onOvertaken={onOvertaken}
    />
  );
}

/** mikraal moves no money: it is written down what was done, and only once. */
export function SettleRefund({ payment: { id, amountCents, member }, outcome, onDone, onOvertaken }: DecidingProps & { outcome: RefundOutcome }) {
  const t = useTexts();
  const locale = useTextsLocale();
  const amount = euros(amountCents, locale);
  const which = outcome === "refunded" ? "yes" : "no";
  return (
    <DecisionForm
      title={t(`payment.refund.${which}.title`, { amount })}
      description={t(`payment.refund.${which}.text`)}
      confirmLabel={t(`payment.refund.${which}.confirm`)}
      onConfirm={() => decide(() => payments.settleRefund(id, outcome), async () => t("payments.changed"), CHANGED)}
      onDone={() => onDone(t(`payment.refund.${outcome}.done`, { amount, name: nameOf(member) }))}
      onOvertaken={onOvertaken}
    />
  );
}
