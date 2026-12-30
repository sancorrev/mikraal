"use client";

import { useRef, useState } from "react";
import { centsOf } from "@/lib/money";
import { payments } from "@/lib/payments";
import { nameOf } from "@/lib/payments/describe";
import { LENGTHS } from "@/lib/payments/fee-draft";
import type { PayingMember } from "@/lib/payments/types";
import { useResource } from "@/lib/use-resource";
import { uuidv7 } from "@/lib/uuid";
import { SelectField } from "../ChoiceField";
import { useToday } from "../frame/use-today";
import { CannotDo } from "../review/CannotDo";
import { DecisionForm } from "../review/DecisionForm";
import { ShortField } from "../ShortField";
import { ResourceView } from "../states/ResourceView";
import { useTexts } from "../Texts";
import { DialogTitle } from "../ui/dialog";

/** One payment for one person. For many there are the fees. */
export function AskPayment({ onDone }: { onDone: (text: string) => void }) {
  const t = useTexts();
  const [members, reload] = useResource(payments.members);
  if (members.status !== "ready") {
    return (
      <>
        <DialogTitle>{t("payments.ask.title")}</DialogTitle>
        <ResourceView resource={members} onRetry={reload}>{() => null}</ResourceView>
      </>
    );
  }
  if (members.data.length === 0) return <CannotDo title={t("payments.ask.title")} text={t("payments.ask.nobody")} />;
  return <AskForm members={members.data} onDone={onDone} />;
}

type Gap = { field: "title" | "amount" | "date"; text: "payments.missing.title" | "payments.missing.amount" | "payments.missing.date" | "payments.missing.past" };

function AskForm({ members, onDone }: { members: readonly PayingMember[]; onDone: (text: string) => void }) {
  const t = useTexts();
  const today = useToday();
  const fields = useRef<HTMLDivElement>(null);
  const [draft, setDraft] = useState({ memberId: members[0]!.id, title: "", amount: "", dueDate: "" });
  // An id for each thing that is asked for: the server takes it as the same payment however many times it arrives.
  const [id, setId] = useState(() => uuidv7());
  const [gap, setGap] = useState<Gap>();
  const chosen = members.find((one) => one.id === draft.memberId)!;
  const change = (part: Partial<typeof draft>) => {
    setDraft({ ...draft, ...part });
    setId(uuidv7());
    setGap(undefined);
  };
  const missing = (field: Gap["field"]) => (gap?.field === field ? t(gap.text) : undefined);

  function ask() {
    const { memberId, title, amount, dueDate } = draft;
    const found = gapOf(draft, today);
    setGap(found);
    if (found) {
      fields.current?.querySelector<HTMLElement>(`[data-field="${found.field}"] input`)?.focus();
      return undefined;
    }
    return payments.ask({ id, memberId, title: title.trim(), amountCents: centsOf(amount)!, dueDate }).then(() => undefined);
  }

  return (
    <DecisionForm
      title={t("payments.ask.title")}
      description={t("payments.ask.text")}
      confirmLabel={t("payments.ask.confirm")}
      onConfirm={ask}
      onDone={() => onDone(t("payments.ask.done", { name: nameOf(chosen) }))}
    >
      <div ref={fields} className="flex flex-col gap-4">
        <SelectField
          label={t("payments.member")}
          options={members.map((one) => ({ id: one.id, label: one.section ? t("payments.ask.member", { name: nameOf(one), section: one.section.name }) : nameOf(one) }))}
          value={draft.memberId}
          onChange={(memberId) => change({ memberId })}
        />
        <ShortField
          field="title"
          label={t("payments.title")}
          help={t("payments.ask.privacy")}
          value={draft.title}
          maxLength={LENGTHS.title}
          isRequired
          missing={missing("title")}
          onChange={(title) => change({ title })}
        />
        <div className="grid gap-4 tablet:grid-cols-2">
          <ShortField field="amount" label={t("payments.ask.amount")} inputMode="decimal" value={draft.amount} isRequired missing={missing("amount")} onChange={(amount) => change({ amount })} />
          <ShortField field="date" label={t("payments.ask.due")} type="date" value={draft.dueDate} isRequired missing={missing("date")} onChange={(dueDate) => change({ dueDate })} />
        </div>
      </div>
    </DecisionForm>
  );
}

function gapOf({ title, amount, dueDate }: { title: string; amount: string; dueDate: string }, today: string): Gap | undefined {
  if (!title.trim()) return { field: "title", text: "payments.missing.title" };
  if (!centsOf(amount)) return { field: "amount", text: "payments.missing.amount" };
  if (!dueDate) return { field: "date", text: "payments.missing.date" };
  return dueDate < today ? { field: "date", text: "payments.missing.past" } : undefined;
}
