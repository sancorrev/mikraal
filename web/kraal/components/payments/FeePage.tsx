"use client";

import { useCallback, useState } from "react";
import { ApiError } from "@/lib/api/errors";
import { fullDate } from "@/lib/dates";
import { euros } from "@/lib/money";
import { fees } from "@/lib/payments";
import { feeState, percentOf, whomOf } from "@/lib/payments/describe";
import { controlHref, FEES, PAYMENTS } from "@/lib/payments/routes";
import type { Fee } from "@/lib/payments/types";
import { useResource } from "@/lib/use-resource";
import { BrandPanel } from "../BrandPanel";
import { CheckboxRow } from "../CheckboxRow";
import { DoneNotice } from "../DoneNotice";
import { Facts } from "../Facts";
import { useFrame } from "../frame/FrameContext";
import { KraalPage } from "../frame/KraalPage";
import { Meter } from "../Meter";
import { QuietMosaic } from "../mosaic/QuietMosaic";
import { PageLayout } from "../PageLayout";
import { DecisionForm } from "../review/DecisionForm";
import { ReviewDialog } from "../review/ReviewDialog";
import { Section } from "../Section";
import { ResourceView } from "../states/ResourceView";
import { StatusChip } from "../StatusChip";
import { useTexts, useTextsLocale } from "../Texts";
import { Button } from "../ui/button";
import { PanelLinks } from "./PanelLinks";

/** They are few, and the server gives them all together. */
async function oneOf(id: string, signal: AbortSignal): Promise<Fee> {
  const found = (await fees.list(signal)).find((fee) => fee.id === id);
  if (!found) throw new ApiError("not-found", 404);
  return found;
}

export function FeePage({ id }: { id: string }) {
  const t = useTexts();
  const [fee, reload] = useResource(useCallback((signal: AbortSignal) => oneOf(id, signal), [id]));
  return (
    <KraalPage
      title={fee.status === "ready" ? fee.data.title : t("fees.fee")}
      trail={[{ label: t("nav.payments"), href: PAYMENTS }, { label: t("fees.title"), href: FEES }]}
    >
      <ResourceView resource={fee} onRetry={reload}>
        {(data) => <Loaded fee={data} onChanged={reload} />}
      </ResourceView>
    </KraalPage>
  );
}

function Loaded({ fee, onChanged }: { fee: Fee; onChanged: () => void }) {
  const t = useTexts();
  const locale = useTextsLocale();
  const [isClosing, setIsClosing] = useState(false);
  const [done, setDone] = useState<string>();
  const isActive = fee.status === "active";
  return (
    <>
      <PageLayout
        summary={
          <BrandPanel ornament={<QuietMosaic className="absolute inset-y-0 right-0 h-full w-[36%]" />}>
            <div className="flex min-h-[5rem] flex-col justify-end pr-[40%]">
              <p className="text-title tabular-nums">{euros(fee.amountCents, locale)}</p>
              <p>{t("fees.each")}</p>
            </div>
          </BrandPanel>
        }
        actions={
          <Section level={2} title={t("fees.after")}>
            <StatusChip {...feeState(t, fee)} label={t(isActive ? "fees.after.active" : "fees.after.closed")} className="self-start" />
            {isActive && <Button onClick={() => setIsClosing(true)}>{t("fees.close")}</Button>}
          </Section>
        }
      >
        <DoneNotice text={done} />
        <Section level={2} title={t("fees.collected")} note={t("fees.percent", { percent: percentOf(fee) })}>
          <p>
            <span className="text-heading tabular-nums">{euros(fee.paidCents, locale)}</span>{" "}
            <span className="text-ink-soft tabular-nums">{t("fees.collected.outOf", { asked: euros(fee.askedCents, locale) })}</span>
          </p>
          <Meter value={fee.paidCents} max={fee.askedCents} tone="settled" />
          <PanelLinks links={[{ label: t("control.title"), href: controlHref(fee.id) }]} />
        </Section>
        <HowAsked fee={fee} />
      </PageLayout>
      <ReviewDialog isOpen={isClosing} onOpenChange={setIsClosing}>
        <CloseFee
          fee={fee}
          onDone={(text) => {
            setIsClosing(false);
            setDone(text);
            onChanged();
          }}
        />
      </ReviewDialog>
    </>
  );
}

function HowAsked({ fee }: { fee: Fee }) {
  const t = useTexts();
  const locale = useTextsLocale();
  const { timeZone } = useFrame().workspace.group;
  const { instalments, siblingDiscount, members, roundName } = fee;
  return (
    <Section level={2} title={t("fees.how")}>
      <Facts
        facts={[
          { label: t("fees.whom"), value: whomOf(t, fee, locale) },
          { label: t("fees.members"), value: members },
          { label: t("fees.discount"), value: t(siblingDiscount ? "fees.discount.yes" : "fees.discount.no") },
          { label: t("fees.round"), value: roundName },
        ]}
      />
      <ul className="flex flex-col divide-y divide-line border-t border-line">
        {instalments.map(({ position, dueDate, amountCents }) => {
          const date = fullDate(dueDate, timeZone, locale);
          return (
            <li key={position} className="flex flex-wrap justify-between gap-x-4 py-2 last:pb-0">
              <span>{instalments.length === 1 ? t("fees.until", { date }) : t("fees.part.until", { position, date })}</span>
              <span className="text-strong tabular-nums">{euros(amountCents, locale)}</span>
            </li>
          );
        })}
      </ul>
    </Section>
  );
}

/** Whoever has already sent a proof gets an answer, in any case. */
function CloseFee({ fee: { id, title }, onDone }: { fee: Fee; onDone: (text: string) => void }) {
  const t = useTexts();
  const [cancels, setCancels] = useState(false);
  return (
    <DecisionForm
      title={t("fees.close.title", { title })}
      description={t("fees.close.text")}
      confirmLabel={t("fees.close")}
      onConfirm={() => fees.close(id, cancels).then(() => undefined)}
      onDone={() => onDone(t(cancels ? "fees.close.done.cancelled" : "fees.close.done"))}
    >
      <CheckboxRow label={t("fees.close.cancel")} isChecked={cancels} onChange={setCancels} />
    </DecisionForm>
  );
}
