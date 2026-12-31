"use client";

import { shortDate } from "@mikraal/common/formats";
import { euros } from "@/lib/money";
import { nameOf, transferOf } from "@/lib/payments/describe";
import { PAYMENTS, PROOFS } from "@/lib/payments/routes";
import type { Payment } from "@/lib/payments/types";
import { useQueue } from "@/lib/requests/use-queue";
import { DoneNotice } from "../DoneNotice";
import { useFrame } from "../frame/FrameContext";
import { KraalPage } from "../frame/KraalPage";
import { ReviewTray, type TrayItem } from "../review/ReviewTray";
import { AllQuiet } from "../states/AllQuiet";
import { ResourceView } from "../states/ResourceView";
import { useTexts, useTextsLocale } from "../Texts";
import { ProofDetail } from "./ProofDetail";
import { usePayments } from "./use-payments";

/** The proofs that wait for an answer, whoever has waited longest first. The bank has the last word. */
export function ProofsPage() {
  const t = useTexts();
  const locale = useTextsLocale();
  const { refreshSummary, workspace } = useFrame();
  const list = usePayments("in-review", "");
  const queue = useQueue(PROOFS, list.rows, () => {
    list.reload();
    refreshSummary();
  });
  const { openId, waiting } = queue;
  const row = (payment: Payment): TrayItem => {
    const { title, amountCents } = transferOf(t, payment);
    return {
      id: payment.id,
      title: nameOf(payment.member),
      subtitle: t("proofs.row", { title, amount: euros(amountCents, locale) }),
      when: payment.sentAt ? shortDate(payment.sentAt, workspace.group.timeZone, locale) : "",
    };
  };
  return (
    <KraalPage title={t("proofs.title")} trail={[{ label: t("nav.payments"), href: PAYMENTS }]}>
      <DoneNotice text={queue.outcome?.text} />
      <ResourceView
        resource={list.resource}
        onRetry={list.reload}
        empty={{ when: () => waiting.length === 0 && !openId, show: <AllQuiet title={t("proofs.empty.title")} text={t("proofs.empty.text")} /> }}
      >
        {() => (
          <ReviewTray label={t("proofs.title")} groups={[{ id: "all", items: waiting.map(row) }]} openId={openId} onOpen={queue.open}>
            {openId && <ProofDetail key={openId} id={openId} onSettled={(text) => queue.settle(openId, text, waiting.map(({ id }) => id))} />}
          </ReviewTray>
        )}
      </ResourceView>
    </KraalPage>
  );
}
