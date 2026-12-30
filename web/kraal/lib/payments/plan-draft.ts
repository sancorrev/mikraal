import { centsOf, writtenAmount } from "../money";
import type { PaymentPlan, PlanAdjustment } from "./types";

/** What is being changed of a plan, as it is in the fields. */
export interface PlanDraft {
  lines: readonly { id: string; amount: string; dueDate: string }[];
  reason: string;
}

export const draftOfPlan = ({ lines }: Pick<PaymentPlan, "lines">): PlanDraft => ({
  lines: lines.map(({ id, amountCents, dueDate }) => ({ id, amount: writtenAmount(amountCents), dueDate })),
  reason: "",
});

/** 0 is an answer here: that payment is not asked for. */
const askedCents = (written: string): number | undefined => (written.trim() ? centsOf(written) : undefined);

export type PlanGap = "no-amount" | "no-date" | "past-date" | "no-reason";
export interface MissingInPlan {
  gap: PlanGap;
  /** `amount-0`, `date-0` or `reason`. */
  field: string;
}

/** Only what has changed: the rest goes on as it is, also a day that has gone by since it was proposed. */
export const changedLines = ({ lines }: Pick<PaymentPlan, "lines">, draft: PlanDraft): PlanAdjustment["lines"] =>
  draft.lines.flatMap(({ id, amount, dueDate }, at) => {
    const cents = askedCents(amount);
    const before = lines[at]!;
    return cents === undefined || (cents === before.amountCents && dueDate === before.dueDate) ? [] : [{ id, amountCents: cents, dueDate }];
  });

export function planGap(plan: Pick<PaymentPlan, "lines">, draft: PlanDraft, today: string): MissingInPlan | undefined {
  for (const [at, { amount, dueDate }] of draft.lines.entries()) {
    if (askedCents(amount) === undefined) return { gap: "no-amount", field: `amount-${at}` };
    if (!dueDate) return { gap: "no-date", field: `date-${at}` };
    if (dueDate !== plan.lines[at]!.dueDate && dueDate < today) return { gap: "past-date", field: `date-${at}` };
  }
  return draft.reason.trim() ? undefined : { gap: "no-reason", field: "reason" };
}
