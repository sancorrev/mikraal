"use client";

import type { ReactNode } from "react";
import type { MessageKey } from "@mikraal/common/i18n";
import { LongField } from "@/components/controls";
import { AnswerPair } from "@/components/inside/AnswerPair";
import { Title } from "@/components/inside/pieces";
import { useT } from "@/components/Locale";
import { Screen } from "@/components/Screen";
import { Button } from "@/components/ui";
import { askOf, DETAILS, noOf, type Person } from "@/lib/health/describe";
import { MAX, newAllergy, newMedicine, type BlockDraft, type DraftAnswer, type HealthDraft } from "@/lib/health/draft";
import { fieldOf, isDetail, isList, type Question } from "@/lib/health/questions";
import type { HealthFormField } from "@/lib/health/types";
import { Contacts } from "./Contacts";
import { Allergies, Medicines } from "./Items";
import { PLAIN_TEXT } from "./plain-text";
import u from "@/components/inside/inside.module.css";
import s from "@/components/inside/blocks.module.css";

/** 28 · One question. It can be left without an answer, and it says so instead of taking it as a «no». */
export function QuestionStep(props: {
  header: ReactNode;
  question: Question;
  fields: readonly HealthFormField[];
  person: Person;
  groupName?: string;
  firstTime: boolean;
  draft: HealthDraft;
  /** As it was when the person started, to know what was already written. */
  before: HealthDraft;
  onChange: (draft: HealthDraft) => void;
  /** What is left to be able to go on. */
  missing?: MessageKey;
  onLeaveUnanswered: () => void;
  onNext: () => void;
}) {
  const t = useT();
  const { question: q, draft, person, onChange, missing } = props;
  const ask = askOf(t, q, props.fields, person);
  const block = blockIn(q, draft);
  const answer = isList(q) ? draft[q].answer : block?.answer;
  const field = fieldOf(q, props.fields);
  const isPair = q !== "contacts" && field?.kind !== "text";

  const choose = (value: DraftAnswer) => {
    if (q === "allergies") onChange({ ...draft, allergies: { answer: value, items: value === "yes" && draft.allergies.items.length === 0 ? [newAllergy()] : draft.allergies.items } });
    else if (q === "medication") onChange({ ...draft, medication: { answer: value, items: value === "yes" && draft.medication.items.length === 0 ? [newMedicine()] : draft.medication.items } });
    else if (block) onChange(withBlock(q, draft, { ...block, answer: value }));
  };
  const write = (details: string) => block && onChange(withBlock(q, draft, { ...block, details }));
  const mayLeave = isPair ? answer === undefined : missing !== undefined;
  const help =
    q === "contacts"
      ? t("health.contacts.help")
      : field
        ? props.groupName && t("health.askedBy", { group: props.groupName })
        : answer === "yes" || q === "observations"
          ? undefined
          : person.isMe
            ? t("health.writeMe")
            : t("health.write", { name: person.name });

  return (
    <Screen
      gap={28}
      header={props.header}
      offlineMessage="health.offline"
      actions={
        <>
          {mayLeave && <button type="button" className={[s.link, s.linkCentred].join(" ")} onClick={props.onLeaveUnanswered}>{t("health.leaveUnanswered")}</button>}
          {missing ? <Button kind="disabled">{t(missing)}</Button> : <Button arrow onClick={props.onNext}>{t("health.next")}</Button>}
        </>
      }
    >
      <div className={s.heading}>
        <Title as="h1" size={44} focusable>{ask}</Title>
        {help && <p className={u.help17}>{help}</p>}
      </div>
      {isPair && (
        <AnswerPair label={ask} options={[{ value: "yes", label: t("health.yes") }, { value: "no", label: t("health.no") }]} value={answer} onChange={choose} />
      )}
      {answer === "no" && (isList(q) || isDetail(q)) && (
        <div className={s.closer} role="status">
          <p className={[s.small, s.soft].join(" ")}>{t(person.isMe ? "health.willSayMe" : "health.willSay")}</p>
          <Title as="p" size={27}>{noOf(t, q, person)}</Title>
        </div>
      )}
      {q === "allergies" && answer === "yes" && (
        <Allergies
          items={draft.allergies.items}
          before={props.before.allergies.items}
          person={person}
          onChange={(items) => onChange({ ...draft, allergies: items.length > 0 ? { answer: "yes", items } : { answer: undefined, items } })}
        />
      )}
      {q === "medication" && answer === "yes" && (
        <Medicines
          items={draft.medication.items}
          before={props.before.medication.items}
          person={person}
          note={props.firstTime}
          onChange={(items) => onChange({ ...draft, medication: items.length > 0 ? { answer: "yes", items } : { answer: undefined, items } })}
        />
      )}
      {isDetail(q) && answer === "yes" && <LongField label={t(DETAILS[q])} value={draft[q].details} maxLength={MAX.details} onChange={(e) => write(e.target.value)} {...PLAIN_TEXT} />}
      {field?.kind === "text" && <LongField label={t("health.answer")} value={block?.details ?? ""} maxLength={MAX.details} onChange={(e) => write(e.target.value)} {...PLAIN_TEXT} />}
      {q === "contacts" && <Contacts contacts={draft.contacts} onChange={(contacts) => onChange({ ...draft, contacts })} />}
    </Screen>
  );
}

/** The questions with one answer and one text. */
function blockIn(q: Question, draft: HealthDraft): BlockDraft | undefined {
  if (isDetail(q)) return draft[q];
  return q.startsWith("extra:") ? draft.extra[q.slice("extra:".length)] : undefined;
}
function withBlock(q: Question, draft: HealthDraft, block: BlockDraft): HealthDraft {
  if (isDetail(q)) return { ...draft, [q]: block };
  return { ...draft, extra: { ...draft.extra, [q.slice("extra:".length)]: block } };
}
