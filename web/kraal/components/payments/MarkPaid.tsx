"use client";

import { useRef, useState } from "react";
import { euros } from "@/lib/money";
import { control } from "@/lib/payments";
import { METHODS, MOST_AT_ONCE, type MarkChoice } from "@/lib/payments/control";
import { LENGTHS } from "@/lib/payments/fee-draft";
import { dateGap } from "@/lib/payments/ledger-draft";
import type { PayMethod } from "@/lib/payments/types";
import { uuidv7 } from "@/lib/uuid";
import { ChoiceField, SelectField } from "../ChoiceField";
import { useToday } from "../frame/use-today";
import { CannotDo } from "../review/CannotDo";
import { DecisionForm } from "../review/DecisionForm";
import { ShortField } from "../ShortField";
import { useTexts, useTextsLocale } from "../Texts";
import { DATE_GAPS } from "./date-gaps";

interface MarkPaidProps {
  /** Of whom and of what: «Vera Molina y Aitor Ruiz, Cuota de ronda». */
  whose: string;
  /** What can be marked at once; nothing if it is all paid, or waits for an answer. */
  choices: readonly MarkChoice[];
  /** Some of what they have waits with a proof, and stays out. */
  hasProofs?: boolean;
  isOfSeveral?: boolean;
  onDone: (text: string) => void;
}

/** Paid without a proof, because it was given by hand or was seen in the bank: the families get their receipt all the same. */
export function MarkPaid(props: MarkPaidProps) {
  const t = useTexts();
  const [first] = props.choices;
  return first ? <MarkForm {...props} first={first} /> : <CannotDo title={t("control.mark")} text={t("control.mark.nothing")} />;
}

function MarkForm({ whose, choices, hasProofs, isOfSeveral, first, onDone }: MarkPaidProps & { first: MarkChoice }) {
  const t = useTexts();
  const locale = useTextsLocale();
  const today = useToday();
  const fields = useRef<HTMLDivElement>(null);
  const [draft, setDraft] = useState({ choiceId: first.id, method: "transfer" as PayMethod, receivedOn: today, note: "" });
  // An id for each thing that is marked: the server takes it as the same however many times it arrives.
  const [id, setId] = useState(() => uuidv7());
  const [wasTried, setWasTried] = useState(false);
  const { cents, paymentIds } = choices.find((one) => one.id === draft.choiceId) ?? first;
  const amount = euros(cents, locale);
  const gap = dateGap(draft.receivedOn, today);
  const isTooMany = paymentIds.length > MOST_AT_ONCE;
  const change = (part: Partial<typeof draft>) => {
    setDraft({ ...draft, ...part });
    setId(uuidv7());
    setWasTried(false);
  };

  function mark() {
    setWasTried(true);
    if (gap) fields.current?.querySelector<HTMLElement>('[data-field="date"] input')?.focus();
    if (gap || isTooMany) return undefined;
    const { method, receivedOn, note } = draft;
    return control.mark({ id, paymentIds: [...paymentIds], method, receivedOn, ...(note.trim() ? { note: note.trim() } : {}) });
  }

  return (
    <DecisionForm
      title={t("control.mark")}
      description={whose}
      confirmLabel={t("control.mark.confirm", { amount })}
      onConfirm={mark}
      onDone={() => onDone(t(isOfSeveral ? "control.mark.done.many" : "control.mark.done", { amount }))}
    >
      <div ref={fields} className="flex flex-col gap-4">
        <SelectField label={t("control.mark.what")} options={choices} value={draft.choiceId} onChange={(choiceId) => change({ choiceId })} />
        <ChoiceField label={t("control.mark.how")} options={METHODS.map((one) => ({ id: one, label: t(`control.mark.how.${one}`) }))} value={draft.method} onChange={(method) => change({ method })} />
        <ShortField
          field="date"
          label={t("control.mark.when")}
          type="date"
          value={draft.receivedOn}
          isRequired
          missing={wasTried && gap ? t(DATE_GAPS[gap]) : undefined}
          onChange={(receivedOn) => change({ receivedOn })}
        />
        <ShortField field="note" label={t("control.mark.note")} value={draft.note} maxLength={LENGTHS.note} missing={undefined} onChange={(note) => change({ note })} />
        {isTooMany && <p role="alert">{t("control.mark.tooMany", { count: MOST_AT_ONCE })}</p>}
        <p className="text-small text-ink-soft">
          {hasProofs && `${t("control.mark.skipped")} `}
          {t("control.mark.after")}
        </p>
      </div>
    </DecisionForm>
  );
}
