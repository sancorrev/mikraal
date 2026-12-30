"use client";

import { useRef, useState } from "react";
import type { MessageKey } from "@/lib/i18n";
import { plans } from "@/lib/payments";
import { nameOf, titleOf } from "@/lib/payments/describe";
import { LENGTHS } from "@/lib/payments/fee-draft";
import { changedLines, draftOfPlan, planGap, type MissingInPlan, type PlanDraft, type PlanGap } from "@/lib/payments/plan-draft";
import type { PaymentPlan } from "@/lib/payments/types";
import { decide } from "@/lib/requests/overtaken";
import { useToday } from "../frame/use-today";
import { Missing } from "../Missing";
import { DecisionForm } from "../review/DecisionForm";
import { MessageField } from "../review/MessageField";
import { ShortField } from "../ShortField";
import { useTexts } from "../Texts";

/** What the server says when it is no longer the plan that was being looked at. */
export const PLAN_CHANGED: ReadonlySet<string> = new Set(["payment-plan-changed", "payment-plan-not-open"]);

const GAPS: Readonly<Record<PlanGap, MessageKey>> = {
  "no-amount": "payments.missing.amount",
  "no-date": "payments.missing.date",
  "past-date": "payments.missing.past",
  "no-reason": "plans.adjust.reason.missing",
};

interface AdjustPlanProps {
  plan: PaymentPlan;
  onDone: () => void;
  onOvertaken: (what: string) => void;
}

export function AdjustPlan({ plan, onDone, onOvertaken }: AdjustPlanProps) {
  const t = useTexts();
  const today = useToday();
  const fields = useRef<HTMLDivElement>(null);
  const [draft, setDraft] = useState(() => draftOfPlan(plan));
  const [missing, setMissing] = useState<MissingInPlan>();
  const [isUnchanged, setIsUnchanged] = useState(false);
  const missingIn = (field: string) => (missing?.field === field ? t(GAPS[missing.gap]) : undefined);
  const change = (next: PlanDraft) => {
    setDraft(next);
    setMissing(undefined);
    setIsUnchanged(false);
  };
  const changeLine = (at: number, part: Partial<PlanDraft["lines"][number]>) =>
    change({ ...draft, lines: draft.lines.map((line, n) => (n === at ? { ...line, ...part } : line)) });

  function save() {
    const gap = planGap(plan, draft, today);
    const lines = changedLines(plan, draft);
    const isSame = gap?.gap !== "no-amount" && gap?.gap !== "no-date" && lines.length === 0;
    setIsUnchanged(isSame);
    setMissing(isSame ? undefined : gap);
    if (isSame) return undefined;
    if (gap) {
      fields.current?.querySelector<HTMLElement>(`[data-field="${gap.field}"] :is(input, textarea)`)?.focus();
      return undefined;
    }
    return decide(() => plans.adjust(plan.id, { version: plan.version, reason: draft.reason.trim(), lines }), async () => t("plans.changed"), PLAN_CHANGED);
  }

  return (
    <DecisionForm
      title={t("plans.adjust.title", { name: nameOf(plan.member) })}
      description={t("plans.adjust.text")}
      confirmLabel={t("plans.adjust.confirm")}
      onConfirm={save}
      onDone={onDone}
      onOvertaken={onOvertaken}
    >
      <div ref={fields} className="flex flex-col gap-4">
        {plan.lines.map((line, at) => (
          <fieldset key={line.id} className="grid min-w-0 grid-cols-[repeat(auto-fit,minmax(min(9rem,100%),1fr))] gap-x-4 gap-y-2">
            <legend className="mb-1 text-strong">{titleOf(t, line)}</legend>
            <ShortField
              field={`amount-${at}`}
              label={t("plans.adjust.amount")}
              inputMode="decimal"
              value={draft.lines[at]!.amount}
              isRequired
              missing={missingIn(`amount-${at}`)}
              onChange={(amount) => changeLine(at, { amount })}
            />
            <ShortField
              field={`date-${at}`}
              label={t("payments.due")}
              type="date"
              value={draft.lines[at]!.dueDate}
              isRequired
              missing={missingIn(`date-${at}`)}
              onChange={(dueDate) => changeLine(at, { dueDate })}
            />
          </fieldset>
        ))}
        <div data-field="reason">
          <MessageField label={t("plans.adjust.reason")} value={draft.reason} rows={2} maxLength={LENGTHS.reason} isRequired missing={missingIn("reason")} onChange={(reason) => change({ ...draft, reason })} />
        </div>
        <Missing text={isUnchanged ? t("plans.adjust.none") : undefined} />
      </div>
    </DecisionForm>
  );
}
