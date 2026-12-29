"use client";

import type { ReactNode } from "react";
import { Field, LongField } from "@/components/controls";
import { AnswerPair } from "@/components/inside/AnswerPair";
import { Title } from "@/components/inside/pieces";
import { useT } from "@/components/Locale";
import { Button } from "@/components/ui";
import { CARRIES, REACTION, said, type Person } from "@/lib/health/describe";
import { MAX, newAllergy, newMedicine, type AllergyDraft, type MedicineDraft } from "@/lib/health/draft";
import { PLAIN_TEXT } from "./plain-text";
import s from "@/components/inside/blocks.module.css";
import f from "./fill-in.module.css";

/** «Dosis (opcional)». */
function Optional({ children }: { children: ReactNode }) {
  const t = useT();
  return <>{children} <span className={f.optional}>{t("health.optional")}</span></>;
}

interface Listed {
  key: number;
}

/** The ones written, one after another, with how to add and take away. */
function List<T extends Listed>(props: {
  title: string;
  items: readonly T[];
  before: readonly T[];
  onChange: (items: T[]) => void;
  create: () => T;
  add: string;
  remove: string;
  children: (item: T, change: (changes: Partial<T>) => void) => ReactNode;
}) {
  const t = useT();
  const { items, onChange } = props;
  return (
    <>
      <section className={f.items}>
        <Title as="h2" size={27}>{t("health.tellUs")}</Title>
        {items.map((item, i) => (
          <div key={item.key} role="group" aria-label={`${props.title} ${i + 1}`} className={f.item}>
            {props.children(item, (changes) => onChange(items.map((x) => (x.key === item.key ? { ...x, ...changes } : x))))}
            {/* The only one, just started, has nothing to take away. */}
            {(items.length > 1 || props.before.some((x) => x.key === item.key)) && (
              <button type="button" className={s.link} onClick={() => onChange(items.filter((x) => x.key !== item.key))}>{props.remove}</button>
            )}
          </div>
        ))}
      </section>
      {items.length < MAX.items && <Button kind="secondary" icon="plus" onClick={() => onChange([...items, props.create()])}>{props.add}</Button>}
    </>
  );
}

export function Allergies(props: { items: readonly AllergyDraft[]; before: readonly AllergyDraft[]; person: Person; onChange: (items: AllergyDraft[]) => void }) {
  const t = useT();
  return (
    <List title={t("health.allergies")} items={props.items} before={props.before} onChange={props.onChange} create={newAllergy} add={t("health.allergies.add")} remove={t("health.allergies.remove")}>
      {(a, change) => (
        <>
          <Field label={t("health.allergies.what")} value={a.what} maxLength={MAX.what} onChange={(e) => change({ what: e.target.value })} {...PLAIN_TEXT} />
          <LongField label={<Optional>{said(t, REACTION, props.person)}</Optional>} value={a.reaction} maxLength={MAX.long} onChange={(e) => change({ reaction: e.target.value })} {...PLAIN_TEXT} />
          <LongField label={<Optional>{t("health.allergies.action")}</Optional>} value={a.action} maxLength={MAX.long} onChange={(e) => change({ action: e.target.value })} {...PLAIN_TEXT} />
        </>
      )}
    </List>
  );
}

export function Medicines(props: { items: readonly MedicineDraft[]; before: readonly MedicineDraft[]; person: Person; note: boolean; onChange: (items: MedicineDraft[]) => void }) {
  const t = useT();
  const carries = said(t, CARRIES, props.person);
  return (
    <>
      <List title={t("health.medication")} items={props.items} before={props.before} onChange={props.onChange} create={newMedicine} add={t("health.medication.add")} remove={t("health.medication.remove")}>
        {(m, change) => (
          <>
            <Field label={t("health.medication.name")} value={m.name} maxLength={MAX.medicine} onChange={(e) => change({ name: e.target.value })} {...PLAIN_TEXT} />
            <Field label={<Optional>{t("health.medication.dose")}</Optional>} value={m.dose} maxLength={MAX.dose} onChange={(e) => change({ dose: e.target.value })} {...PLAIN_TEXT} />
            <LongField label={<Optional>{t("health.medication.schedule")}</Optional>} value={m.schedule} maxLength={MAX.long} onChange={(e) => change({ schedule: e.target.value })} {...PLAIN_TEXT} />
            {/* A pair and not a switch: one that is off would be saved as a «no» nobody has said. */}
            <div className={f.carries}>
              <h3 className={s.semibold}>{carries}</h3>
              <AnswerPair low label={carries} options={[{ value: "yes", label: t("health.yes") }, { value: "no", label: t("health.no") }]} value={m.carriesIt} onChange={(v) => change({ carriesIt: v })} />
            </div>
          </>
        )}
      </List>
      {props.note && <p className={[s.small, s.soft].join(" ")}>{t("health.asWritten")}</p>}
    </>
  );
}
