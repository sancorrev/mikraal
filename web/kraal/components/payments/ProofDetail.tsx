"use client";

import { shortDate } from "@mikraal/common/formats";
import { useCallback, useState } from "react";
import { euros } from "@/lib/money";
import { payments } from "@/lib/payments";
import { isRefundDue, nameOf, proofToReview, transferOf } from "@/lib/payments/describe";
import { LENGTHS } from "@/lib/payments/fee-draft";
import type { PaymentDetail, Proof } from "@/lib/payments/types";
import { decide, Overtaken } from "@/lib/requests/overtaken";
import { useAction } from "@/lib/use-action";
import { useResource } from "@/lib/use-resource";
import { useFrame } from "../frame/FrameContext";
import { ProblemText } from "../ProblemText";
import { Resolved } from "../requests/Resolved";
import { DetailLayout } from "../review/DetailLayout";
import { ReasonDialog } from "../review/ReasonDialog";
import { ReviewHeader } from "../review/ReviewHeader";
import { ResourceView } from "../states/ResourceView";
import { useTexts, useTextsLocale } from "../Texts";
import { Button } from "../ui/button";
import { LookForIt } from "./LookForIt";
import { ProofFile } from "./ProofFile";

interface ProofDetailProps {
  id: string;
  onSettled: (text: string) => void;
}

export function ProofDetail({ id, onSettled }: ProofDetailProps) {
  const t = useTexts();
  const [detail, reload] = useResource(useCallback((signal: AbortSignal) => payments.one(id, signal), [id]));
  return (
    <ResourceView resource={detail} onRetry={reload}>
      {(data) => {
        const proof = data.payment.status === "in-review" ? proofToReview(data) : undefined;
        return proof ? <Waiting detail={data} proof={proof} onSettled={onSettled} /> : <Resolved what={t("proofs.gone")} onContinue={() => onSettled(t("proofs.gone"))} />;
      }}
    </ResourceView>
  );
}

/** What the server says when a colleague answered first, or the family's payment is no longer waiting. */
const GONE: ReadonlySet<string> = new Set(["payment-not-open"]);

/** The proof next to what has to be found in the bank: on its own, it is only a picture. */
function Waiting({ detail: { payment }, proof, onSettled }: { detail: PaymentDetail; proof: Proof; onSettled: (text: string) => void }) {
  const t = useTexts();
  const locale = useTextsLocale();
  const { timeZone } = useFrame().workspace.group;
  const [isRejecting, setIsRejecting] = useState(false);
  const name = nameOf(payment.member);
  const { title, amountCents, reference } = transferOf(t, payment);
  const parts = payment.together?.payments;
  const date = shortDate(proof.sentAt, timeZone, locale);
  const gone = async () => t("proofs.gone");

  const accept = useAction(async () => {
    try {
      await decide(async () => {
        const now = await payments.verify(payment.id, proof.id);
        onSettled(isRefundDue(now.payment) ? t("proofs.accepted.refund") : t("proofs.accepted", { receipt: now.receipt?.number ?? "", name }));
      }, gone, GONE);
    } catch (error) {
      if (!(error instanceof Overtaken)) throw error;
      onSettled(error.what);
    }
  });

  return (
    <>
      <DetailLayout
        header={
          <ReviewHeader title={t("proofs.of", { name, title })}>
            {[payment.member.section?.name, proof.name && proof.surnames ? t("proofs.sentBy", { who: nameOf({ name: proof.name, surnames: proof.surnames }), date }) : t("proofs.sent", { date })]
              .filter(Boolean)
              .join(" · ")}
          </ReviewHeader>
        }
        state={<LookForIt amount={euros(amountCents, locale)} reference={reference} />}
        actions={
          <div className="flex flex-col gap-2 border-t border-line pt-4">
            <Button variant="primary" size="lg" aria-disabled={accept.isBusy} onClick={() => void accept.run()}>
              {accept.isBusy ? t("common.busy") : parts ? t("proofs.accept.many", { count: parts }) : t("proofs.accept")}
            </Button>
            <Button size="lg" aria-disabled={accept.isBusy} onClick={() => !accept.isBusy && setIsRejecting(true)}>
              {t("proofs.reject")}
            </Button>
            {parts && <p className="text-small text-ink-soft">{t("proofs.together", { count: parts })}</p>}
            <ProblemText problem={accept.problem} />
          </div>
        }
      >
        <ProofFile paymentId={payment.id} proofId={proof.id} name={t("proofs.file", { name })} />
      </DetailLayout>
      <ReasonDialog
        isOpen={isRejecting}
        onOpenChange={setIsRejecting}
        title={t("proofs.reject.title", { name })}
        description={t(parts ? "proofs.reject.text.many" : "proofs.reject.text")}
        confirmLabel={t("proofs.reject.confirm")}
        isReadByFamily
        maxLength={LENGTHS.message}
        onConfirm={(message) =>
          decide(async () => {
            const now = await payments.reject(payment.id, proof.id, message);
            onSettled(t(now.payment.status === "cancelled" ? "proofs.rejected.over" : "proofs.rejected", { name }));
          }, gone, GONE)
        }
        onOvertaken={onSettled}
      />
    </>
  );
}
