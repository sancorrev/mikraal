"use client";

import { Ban, Download, Undo2 } from "lucide-react";
import Link from "next/link";
import { useCallback, useState } from "react";
import { fullDate, moment } from "@/lib/dates";
import { euros } from "@/lib/money";
import { ROUTES } from "@/lib/navigation/routes";
import { payments } from "@/lib/payments";
import { dueDay, historyOf, isRefundDue, isToPay, nameOf, partOf, stateOf, titleOf } from "@/lib/payments/describe";
import { PAYMENTS, proofHref } from "@/lib/payments/routes";
import type { HandRecord, PaymentDetail } from "@/lib/payments/types";
import { saveFile } from "@/lib/save-file";
import { useAction } from "@/lib/use-action";
import { useResource } from "@/lib/use-resource";
import { BrandPanel } from "../BrandPanel";
import { DoneNotice } from "../DoneNotice";
import { Facts } from "../Facts";
import { useFrame } from "../frame/FrameContext";
import { KraalPage } from "../frame/KraalPage";
import { QuietMosaic } from "../mosaic/QuietMosaic";
import { Notice } from "../Notice";
import { PageLayout } from "../PageLayout";
import { ProblemText } from "../ProblemText";
import { ReviewDialog } from "../review/ReviewDialog";
import { Section } from "../Section";
import { ResourceView } from "../states/ResourceView";
import { StatusChip } from "../StatusChip";
import { useTexts, useTextsLocale } from "../Texts";
import { Button } from "../ui/button";
import { MarkPaid } from "./MarkPaid";
import { CancelPayment, SettleRefund } from "./PaymentDecisions";
import { ProofsPanel } from "./ProofsPanel";
import { UndoPaid } from "./UndoPaid";

/** One payment: how it is, what the family sent and everything that has happened to it. */
export function PaymentPage({ id }: { id: string }) {
  const t = useTexts();
  const [detail, reload] = useResource(useCallback((signal: AbortSignal) => payments.one(id, signal), [id]));
  return (
    <KraalPage title={detail.status === "ready" ? detail.data.payment.title : t("payment.one")} trail={[{ label: t("nav.payments"), href: PAYMENTS }]}>
      <ResourceView resource={detail} onRetry={reload}>
        {(data) => <Loaded detail={data} onChanged={reload} />}
      </ResourceView>
    </KraalPage>
  );
}

function Loaded({ detail, onChanged }: { detail: PaymentDetail; onChanged: () => void }) {
  const t = useTexts();
  const locale = useTextsLocale();
  const { payment, proofs, handRecords } = detail;
  const [asks, setAsks] = useState<"mark" | "undo" | "cancel" | "refunded" | "not-refunded">();
  const [done, setDone] = useState<string>();
  const settle = (text: string | undefined) => {
    setAsks(undefined);
    setDone(text);
    onChanged();
  };
  const deciding = { payment, onDone: settle, onOvertaken: () => settle(undefined) };
  return (
    <>
      <PageLayout
        summary={<Summary detail={detail} />}
        actions={
          isToPay(payment) ? (
            <>
              <Button onClick={() => setAsks("mark")}>{t("payment.mark")}</Button>
              <Button variant="ghost" className="self-center text-ink-soft hover:text-ink" onClick={() => setAsks("cancel")}>
                <Ban aria-hidden="true" strokeWidth={1.75} className="size-icon-sm" />
                {t("payment.cancel")}
              </Button>
            </>
          ) : (
            payment.byHand &&
            !payment.refund && (
              <Button variant="ghost" className="self-center text-ink-soft hover:text-ink" onClick={() => setAsks("undo")}>
                <Undo2 aria-hidden="true" strokeWidth={1.75} className="size-icon-sm" />
                {t("payment.undo")}
              </Button>
            )
          )
        }
      >
        <DoneNotice text={done} />
        {payment.status === "in-review" && (
          <Notice
            tone="attention"
            action={
              <Button asChild size="sm">
                <Link href={proofHref(payment.id)}>{t("payment.review.open")}</Link>
              </Button>
            }
          >
            <p>{t("payment.review")}</p>
          </Notice>
        )}
        {payment.refund && isRefundDue(payment) && (
          <Notice
            tone="attention"
            action={
              <div className="flex flex-wrap gap-2">
                <Button size="sm" onClick={() => setAsks("refunded")}>{t("payment.refund.yes")}</Button>
                <Button size="sm" onClick={() => setAsks("not-refunded")}>{t("payment.refund.no")}</Button>
              </div>
            }
          >
            <p>{t(`payment.refund.${payment.refund.reason}`)}</p>
          </Notice>
        )}
        {proofs.length > 0 && <ProofsPanel paymentId={payment.id} proofs={proofs} name={nameOf(payment.member)} />}
        {handRecords && handRecords.length > 0 && <MarkedByHand records={handRecords} />}
        <History detail={detail} />
      </PageLayout>
      <ReviewDialog isOpen={asks !== undefined && asks !== "undo"} onOpenChange={() => setAsks(undefined)}>
        {asks === "mark" && (
          <MarkPaid
            whose={t("control.whose", { people: nameOf(payment.member), what: payment.title })}
            choices={[{ id: payment.id, label: `${titleOf(t, payment)}, ${euros(payment.amountCents, locale)}`, paymentIds: [payment.id], cents: payment.amountCents }]}
            onDone={settle}
          />
        )}
        {asks === "cancel" && <CancelPayment {...deciding} />}
        {(asks === "refunded" || asks === "not-refunded") && <SettleRefund {...deciding} outcome={asks} />}
      </ReviewDialog>
      <UndoPaid paymentId={asks === "undo" ? payment.id : undefined} onClose={() => setAsks(undefined)} onDone={settle} />
    </>
  );
}

/** Each time somebody of the kraal said that it was paid, also what was undone. Only the treasury reads the notes. */
function MarkedByHand({ records }: { records: readonly HandRecord[] }) {
  const t = useTexts();
  const locale = useTextsLocale();
  const { timeZone } = useFrame().workspace.group;
  return (
    <Section level={2} title={t("payment.hand")}>
      <ul className="flex flex-col divide-y divide-line">
        {records.map(({ method, receivedOn, note, name, surnames, recordedAt, receiptNumber, undoneAt, undoneReason }) => (
          <li key={recordedAt} className="flex flex-col gap-1 py-3 first:pt-0 last:pb-0">
            <span className={undoneAt ? "text-ink-soft" : "text-strong"}>{t(`payment.hand.${method}`, { date: fullDate(receivedOn, timeZone, locale) })}</span>
            <span className="text-small text-ink-soft">
              {name && surnames ? t("payment.hand.by", { who: nameOf({ name, surnames }), receipt: receiptNumber }) : t("payment.hand.byNobody", { receipt: receiptNumber })}
            </span>
            {note && <span className="text-small">{note}</span>}
            {undoneAt && <span className="text-small">{t("payment.hand.undone", { date: fullDate(undoneAt, timeZone, locale), reason: undoneReason ?? "" })}</span>}
          </li>
        ))}
      </ul>
    </Section>
  );
}

function Summary({ detail: { payment, siblingDiscountCents, adjustmentReason, receipt } }: { detail: PaymentDetail }) {
  const t = useTexts();
  const locale = useTextsLocale();
  const { destinations, group } = useFrame().workspace;
  const { member, paidAt } = payment;
  const part = partOf(t, payment);
  const name = nameOf(member);
  return (
    <>
      <BrandPanel ornament={<QuietMosaic className="absolute inset-y-0 right-0 h-full w-[36%]" />}>
        <div className="flex min-h-[5rem] flex-col justify-end pr-[40%]">
          <p className="text-title tabular-nums">{euros(payment.amountCents, locale)}</p>
          <p>{paidAt ? t("payment.paidOn", { date: fullDate(paidAt, group.timeZone, locale) }) : t("payments.dueOn", { date: dueDay(payment.dueDate, locale) })}</p>
        </div>
      </BrandPanel>
      <Section level={2} title={t("payment.facts")}>
        <StatusChip {...stateOf(t, payment)} className="self-start" />
        <Facts
          size="lines"
          facts={[
            {
              label: t("payments.member"),
              value: destinations.includes("roster") ? (
                <Link href={`${ROUTES.roster}/${member.id}`} className="underline underline-offset-2 max-tablet:inline-flex max-tablet:min-h-control max-tablet:items-center">
                  {name}
                </Link>
              ) : (
                name
              ),
            },
            ...(member.section ? [{ label: t("payment.section"), value: member.section.name }] : []),
            ...(part ? [{ label: t("payment.part"), value: part }] : []),
            ...(siblingDiscountCents > 0 ? [{ label: t("payment.discount"), value: t("payment.discount.value", { amount: euros(siblingDiscountCents, locale) }) }] : []),
            ...(adjustmentReason ? [{ label: t("payment.adjusted"), value: adjustmentReason }] : []),
            { label: t("payments.reference"), value: <span className="tabular-nums">{payment.together?.reference ?? payment.reference}</span> },
            ...(payment.together
              ? [{ label: t("payment.together"), value: t("payment.together.value", { amount: euros(payment.together.amountCents, locale), count: payment.together.payments }) }]
              : []),
            ...(receipt ? [{ label: t("payment.receipt"), value: receipt.number }] : []),
          ]}
        />
        {receipt && <DownloadReceipt paymentId={payment.id} number={receipt.number} />}
      </Section>
    </>
  );
}

function DownloadReceipt({ paymentId, number }: { paymentId: string; number: string }) {
  const t = useTexts();
  const { isBusy, problem, run } = useAction(async () => saveFile(await payments.receipt(paymentId), t("payment.receipt.file", { number })));
  return (
    <>
      <ProblemText problem={problem} />
      <div className="-mx-4 -mb-4 flex border-t border-line *:flex-1 *:rounded-none">
        <Button variant="ghost" size="sm" className="compact:min-h-button" aria-disabled={isBusy} onClick={() => void run()}>
          <Download aria-hidden="true" strokeWidth={1.75} className="size-icon-sm" />
          {t(isBusy ? "common.busy" : "payment.receipt.download")}
        </Button>
      </div>
    </>
  );
}

function History({ detail }: { detail: PaymentDetail }) {
  const t = useTexts();
  const locale = useTextsLocale();
  const { timeZone } = useFrame().workspace.group;
  return (
    <Section level={2} title={t("payment.history")}>
      <ol className="flex flex-col divide-y divide-line">
        {historyOf(t, detail).map(({ what, at }) => (
          <li key={`${at} ${what}`} className="flex flex-wrap items-baseline justify-between gap-x-4 py-2 first:pt-0 last:pb-0">
            <span>{what}</span>
            <span className="text-small text-ink-soft tabular-nums">{moment(at, timeZone, locale)}</span>
          </li>
        ))}
      </ol>
    </Section>
  );
}
