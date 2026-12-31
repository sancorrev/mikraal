"use client";

import { Undo2, UsersRound } from "lucide-react";
import Link from "next/link";
import { useCallback, useState } from "react";
import { ApiError } from "@/lib/api/errors";
import { euros } from "@/lib/money";
import { ROUTES } from "@/lib/navigation/routes";
import { control } from "@/lib/payments";
import { boardState, markChoices, paidOf, paymentTitle, toMark, type MarkChoice } from "@/lib/payments/control";
import { isToPay, nameOf } from "@/lib/payments/describe";
import { CONTROL, paymentHref, PAYMENTS, proofHref } from "@/lib/payments/routes";
import type { BoardPayment, BoardRow } from "@/lib/payments/types";
import { useResource } from "@/lib/use-resource";
import { BrandPanel } from "../BrandPanel";
import { DoneNotice } from "../DoneNotice";
import { Facts } from "../Facts";
import { useFrame } from "../frame/FrameContext";
import { KraalPage } from "../frame/KraalPage";
import { QuietMosaic } from "../mosaic/QuietMosaic";
import { PageLayout } from "../PageLayout";
import { ReviewDialog } from "../review/ReviewDialog";
import { Section } from "../Section";
import { ResourceView } from "../states/ResourceView";
import { StatusText } from "../StatusChip";
import { useTexts, useTextsLocale } from "../Texts";
import { Button } from "../ui/button";
import { MarkPaid } from "./MarkPaid";
import { UndoPaid } from "./UndoPaid";

/** The server gives everybody's rows together: this one is looked for among them. */
async function rowOf(memberId: string, signal: AbortSignal): Promise<BoardRow> {
  const found = (await control.board({}, signal)).rows.find(({ member }) => member.id === memberId);
  if (!found) throw new ApiError("not-found", 404);
  return found;
}

/** All that one person has been asked for, with what has just come in by hand marked here. */
export function PayerPage({ id }: { id: string }) {
  const t = useTexts();
  const [row, reload] = useResource(useCallback((signal: AbortSignal) => rowOf(id, signal), [id]));
  return (
    <KraalPage
      title={row.status === "ready" ? nameOf(row.data.member) : t("control.payer")}
      trail={[{ label: t("nav.payments"), href: PAYMENTS }, { label: t("control.title"), href: CONTROL }]}
    >
      <ResourceView resource={row} onRetry={reload}>
        {(data) => <Loaded row={data} onChanged={reload} />}
      </ResourceView>
    </KraalPage>
  );
}

interface Marking {
  title: string;
  choices: MarkChoice[];
}

function Loaded({ row, onChanged }: { row: BoardRow; onChanged: () => void }) {
  const t = useTexts();
  const locale = useTextsLocale();
  const { payments: all } = row;
  const [marking, setMarking] = useState<Marking>();
  const [undoing, setUndoing] = useState<string>();
  const [done, setDone] = useState<string>();
  const settle = (text: string) => {
    setMarking(undefined);
    setUndoing(undefined);
    setDone(text);
    onChanged();
  };
  const left = toMark(row);
  return (
    <>
      <PageLayout
        summary={<Summary row={row} />}
        actions={left.length > 1 && <Button onClick={() => setMarking({ title: t("control.everything"), choices: markChoices(t, [row], [], locale) })}>{t("control.payer.markAll")}</Button>}
      >
        <DoneNotice text={done} />
        <Section level={2} title={t("control.payer.payments")} note={paidOf(t, row)}>
          <ul className="flex flex-col divide-y divide-line">
            {all.map((payment) => (
              <PaymentLine
                key={payment.id}
                payment={payment}
                title={paymentTitle(t, payment, all)}
                onMark={(title) => setMarking({ title, choices: markChoices(t, [{ ...row, payments: [payment] }], [], locale).map((one) => ({ ...one, label: `${title}, ${euros(one.cents, locale)}` })) })}
                onUndo={() => setUndoing(payment.id)}
              />
            ))}
          </ul>
        </Section>
      </PageLayout>
      <ReviewDialog isOpen={marking !== undefined} onOpenChange={() => setMarking(undefined)}>
        {marking && <MarkPaid whose={t("control.whose", { people: nameOf(row.member), what: marking.title })} choices={marking.choices} onDone={settle} />}
      </ReviewDialog>
      <UndoPaid paymentId={undoing} onClose={() => setUndoing(undefined)} onDone={settle} />
    </>
  );
}

interface PaymentLineProps {
  payment: BoardPayment;
  title: string;
  onMark: (title: string) => void;
  onUndo: () => void;
}

function PaymentLine({ payment, title, onMark, onUndo }: PaymentLineProps) {
  const t = useTexts();
  const locale = useTextsLocale();
  return (
    <li className="flex flex-wrap items-center gap-x-4 gap-y-2 py-3 first:pt-0 last:pb-0">
      <div className="flex min-w-0 flex-1 basis-[14rem] flex-col gap-1">
        <Link href={paymentHref(payment.id)} className="text-strong hover:underline max-tablet:flex max-tablet:min-h-control max-tablet:items-center">
          {title}
        </Link>
        <StatusText {...boardState(t, payment)} />
      </div>
      <span className="text-strong tabular-nums">{euros(payment.amountCents, locale)}</span>
      <span className="flex empty:hidden tablet:min-w-[11rem] tablet:justify-end tablet:empty:flex">
        {payment.byHand && (
          <Button size="sm" variant="ghost" aria-label={t("control.undo.of", { title })} onClick={onUndo}>
            <Undo2 aria-hidden="true" strokeWidth={1.75} className="size-icon-sm" />
            {t("control.undo")}
          </Button>
        )}
        {isToPay(payment) && (
          <Button size="sm" aria-label={t("control.payer.markOne", { title })} onClick={() => onMark(title)}>
            {t("control.mark")}
          </Button>
        )}
        {payment.status === "in-review" && (
          <Button asChild size="sm">
            <Link href={proofHref(payment.id)} aria-label={t("control.payer.reviewOne", { title })}>{t("control.payer.review")}</Link>
          </Button>
        )}
      </span>
    </li>
  );
}

function Summary({ row: { member, inGroup, askedCents, paidCents, leftCents } }: { row: BoardRow }) {
  const t = useTexts();
  const locale = useTextsLocale();
  const { destinations } = useFrame().workspace;
  return (
    <>
      <BrandPanel ornament={<QuietMosaic className="absolute inset-y-0 right-0 h-full w-[36%]" />}>
        <div className="flex min-h-[5rem] flex-col justify-end pr-[40%]">
          <p className="text-title tabular-nums">{euros(leftCents, locale)}</p>
          <p>{t("control.payer.toPay")}</p>
        </div>
      </BrandPanel>
      <Section level={2} title={t("control.payer.summary")}>
        <Facts
          size="lines"
          facts={[
            { label: t("control.section"), value: inGroup ? (member.section?.name ?? t("roster.noSection")) : t("control.gone") },
            { label: t("control.collected"), value: euros(paidCents, locale) },
            { label: t("control.payer.total"), value: euros(askedCents, locale) },
          ]}
        />
        {inGroup && destinations.includes("roster") && (
          <div className="-mx-4 -mb-4 flex border-t border-line *:flex-1 *:rounded-none">
            <Button asChild variant="ghost" size="sm" className="compact:min-h-button">
              <Link href={`${ROUTES.roster}/${member.id}`}>
                <UsersRound aria-hidden="true" strokeWidth={1.75} className="size-icon-sm" />
                {t("control.payer.record")}
              </Link>
            </Button>
          </div>
        )}
      </Section>
    </>
  );
}
