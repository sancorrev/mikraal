"use client";

import { useRef, useState } from "react";
import type { MessageKey } from "@/lib/i18n";
import { euros } from "@/lib/money";
import { control, ledger } from "@/lib/payments";
import { LENGTHS } from "@/lib/payments/fee-draft";
import { movementGap, movementOf, type MovementDraft, type MovementGap } from "@/lib/payments/ledger-draft";
import { useResource } from "@/lib/use-resource";
import { uuidv7 } from "@/lib/uuid";
import { ChoiceField, SelectField } from "../ChoiceField";
import { useToday } from "../frame/use-today";
import { DecisionForm } from "../review/DecisionForm";
import { ShortField } from "../ShortField";
import { useTexts, useTextsLocale } from "../Texts";
import { DATE_GAPS } from "./date-gaps";

/** All that has been asked for, not only what has come in: a camp has expenses before anybody pays it. */
const sourcesOf = async (signal: AbortSignal) => (await control.board({}, signal)).sources;

const textOf = (gap: MovementGap): MessageKey => (gap.field === "concept" ? "payments.missing.title" : gap.field === "amount" ? "ledger.missing.amount" : DATE_GAPS[gap.gap]);

export function MovementForm({ onDone }: { onDone: (text: string) => void }) {
  const t = useTexts();
  const locale = useTextsLocale();
  const today = useToday();
  const fields = useRef<HTMLDivElement>(null);
  const [sources] = useResource(sourcesOf);
  const [draft, setDraft] = useState<MovementDraft>({ kind: "expense", concept: "", amount: "", date: today, sourceId: "" });
  const [id, setId] = useState(() => uuidv7());
  const [gap, setGap] = useState<MovementGap>();
  const change = (part: Partial<MovementDraft>) => {
    setDraft({ ...draft, ...part });
    setId(uuidv7());
    setGap(undefined);
  };
  const missing = (field: MovementGap["field"]) => (gap?.field === field ? t(textOf(gap)) : undefined);

  function record() {
    const found = movementGap(draft, today);
    setGap(found);
    if (!found) return ledger.record(movementOf(id, draft));
    fields.current?.querySelector<HTMLElement>(`[data-field="${found.field}"] input`)?.focus();
    return undefined;
  }

  return (
    <DecisionForm
      title={t("ledger.form.title")}
      description={t("ledger.form.text")}
      confirmLabel={t("ledger.form.confirm")}
      onConfirm={record}
      onDone={() => {
        const { kind, concept, amountCents } = movementOf(id, draft);
        onDone(t(`ledger.form.done.${kind}`, { concept, amount: euros(amountCents, locale) }));
      }}
    >
      <div ref={fields} className="flex flex-col gap-4">
        <ChoiceField
          label={t("ledger.form.kind")}
          options={(["expense", "income"] as const).map((one) => ({ id: one, label: t(`ledger.form.kind.${one}`) }))}
          value={draft.kind}
          onChange={(kind) => change({ kind })}
        />
        <ShortField
          field="concept"
          label={t("ledger.form.concept")}
          help={t("ledger.form.concept.help")}
          value={draft.concept}
          maxLength={LENGTHS.title}
          isRequired
          missing={missing("concept")}
          onChange={(concept) => change({ concept })}
        />
        <div className="grid gap-4 tablet:grid-cols-2">
          <ShortField field="amount" label={t("ledger.form.amount")} inputMode="decimal" value={draft.amount} isRequired missing={missing("amount")} onChange={(amount) => change({ amount })} />
          <ShortField field="date" label={t("ledger.form.date")} type="date" value={draft.date} isRequired missing={missing("date")} onChange={(date) => change({ date })} />
        </div>
        <SelectField
          label={t("ledger.form.source")}
          help={t("ledger.form.source.help")}
          options={[{ id: "", label: t("ledger.form.source.none") }, ...(sources.status === "ready" ? sources.data.map(({ id: one, title }) => ({ id: one, label: title })) : [])]}
          value={draft.sourceId}
          onChange={(sourceId) => change({ sourceId })}
        />
      </div>
    </DecisionForm>
  );
}
