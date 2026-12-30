"use client";

import { shortDate } from "@mikraal/common/formats";
import { useState } from "react";
import { euros } from "@/lib/money";
import { plans } from "@/lib/payments";
import { nameOf, siblingsOf } from "@/lib/payments/describe";
import { PAYMENTS, PLANS } from "@/lib/payments/routes";
import type { PaymentPlan } from "@/lib/payments/types";
import { decide, Overtaken } from "@/lib/requests/overtaken";
import { useQueue } from "@/lib/requests/use-queue";
import { useAction } from "@/lib/use-action";
import { useResource } from "@/lib/use-resource";
import { DoneNotice } from "../DoneNotice";
import { useFrame } from "../frame/FrameContext";
import { KraalPage } from "../frame/KraalPage";
import { ProblemText } from "../ProblemText";
import { Resolved } from "../requests/Resolved";
import { DetailLayout } from "../review/DetailLayout";
import { ReviewDialog } from "../review/ReviewDialog";
import { ReviewHeader } from "../review/ReviewHeader";
import { ReviewTray, type TrayItem } from "../review/ReviewTray";
import { AllQuiet } from "../states/AllQuiet";
import { ResourceView } from "../states/ResourceView";
import { useTexts, useTextsLocale } from "../Texts";
import { Button } from "../ui/button";
import { AdjustPlan, PLAN_CHANGED } from "./AdjustPlan";
import { PlanLines } from "./PlanLines";

/** What whoever has just joined would pay. Nothing reaches the family until somebody says it is right. */
export function PlansPage() {
  const t = useTexts();
  const locale = useTextsLocale();
  const { timeZone } = useFrame().workspace.group;
  const [all, reload] = useResource(plans.list);
  const queue = useQueue(PLANS, all.status === "ready" ? all.data : [], reload);
  const { openId, waiting } = queue;
  const open = waiting.find(({ id }) => id === openId);
  const row = ({ id, member, totalCents, proposedAt }: PaymentPlan): TrayItem => ({
    id,
    title: nameOf(member),
    subtitle: [member.section?.name, euros(totalCents, locale)].filter(Boolean).join(" · "),
    when: shortDate(proposedAt, timeZone, locale),
  });
  const settle = (id: string, text: string) => queue.settle(id, text, waiting.map((one) => one.id));
  return (
    <KraalPage title={t("plans.title")} trail={[{ label: t("nav.payments"), href: PAYMENTS }]}>
      <DoneNotice text={queue.outcome?.text} />
      <ResourceView
        resource={all}
        onRetry={reload}
        empty={{ when: () => waiting.length === 0 && !openId, show: <AllQuiet title={t("plans.empty.title")} text={t("plans.empty.text")} /> }}
      >
        {() => (
          <ReviewTray label={t("plans.list")} groups={[{ id: "all", items: waiting.map(row) }]} openId={openId} onOpen={queue.open}>
            {open && <PlanDetail key={open.id} plan={open} onSettled={(text) => settle(open.id, text)} onChanged={reload} />}
            {openId && !open && <Resolved what={t("plans.gone")} onContinue={() => settle(openId, t("plans.gone"))} />}
          </ReviewTray>
        )}
      </ResourceView>
    </KraalPage>
  );
}

interface PlanDetailProps {
  plan: PaymentPlan;
  onSettled: (text: string) => void;
  /** It is still there, with something else in it. */
  onChanged: () => void;
}

function PlanDetail({ plan, onSettled, onChanged }: PlanDetailProps) {
  const t = useTexts();
  const locale = useTextsLocale();
  const { timeZone } = useFrame().workspace.group;
  const [isAdjusting, setIsAdjusting] = useState(false);
  const [done, setDone] = useState<string>();
  const { member, adjustmentReason } = plan;
  const name = nameOf(member);

  const confirming = useAction(async () => {
    setDone(undefined);
    try {
      await decide(() => plans.confirm(plan.id, plan.version), async () => t("plans.changed"), PLAN_CHANGED);
      onSettled(t("plans.confirmed", { name }));
    } catch (error) {
      if (!(error instanceof Overtaken)) throw error;
      // What is seen is no longer what it is: it is read again before it is confirmed.
      setDone(error.what);
      onChanged();
    }
  });

  return (
    <>
      <DetailLayout
        header={
          <ReviewHeader title={t("plans.of", { name })}>
            {[member.section?.name, siblingsOf(t, plan), t("plans.proposed", { date: shortDate(plan.proposedAt, timeZone, locale) })].filter(Boolean).join(" · ")}
          </ReviewHeader>
        }
        state={<p className="text-small text-ink-soft">{t("plans.hidden")}</p>}
        actions={
          <div className="flex flex-col gap-2">
            <Button variant="primary" size="lg" aria-disabled={confirming.isBusy} onClick={() => void confirming.run()}>
              {t(confirming.isBusy ? "common.busy" : "plans.confirm")}
            </Button>
            <Button size="lg" aria-disabled={confirming.isBusy} onClick={() => !confirming.isBusy && setIsAdjusting(true)}>
              {t("plans.adjust")}
            </Button>
            <ProblemText problem={confirming.problem} />
          </div>
        }
      >
        <DoneNotice text={done} />
        <PlanLines plan={plan} />
        {adjustmentReason && (
          <div>
            <p className="text-label text-ink-soft">{t("plans.reason")}</p>
            <p className="wrap-anywhere">{adjustmentReason}</p>
          </div>
        )}
      </DetailLayout>
      <ReviewDialog isOpen={isAdjusting} onOpenChange={setIsAdjusting}>
        <AdjustPlan
          key={plan.version}
          plan={plan}
          onDone={() => {
            setIsAdjusting(false);
            setDone(t("plans.adjusted"));
            onChanged();
          }}
          onOvertaken={(what) => {
            setIsAdjusting(false);
            setDone(what);
            onChanged();
          }}
        />
      </ReviewDialog>
    </>
  );
}
