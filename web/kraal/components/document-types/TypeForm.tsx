"use client";

import { useRef, useState } from "react";
import type { Choice } from "@/lib/choices";
import {
  EXPLANATION_LENGTH, FIELD_OF, NAME_LENGTH, reviewersFor, typeGap, validitiesFor, withChange, type TypeDraft, type TypeGap,
} from "@/lib/document-types/draft";
import { CheckboxRow } from "../CheckboxRow";
import { ChoiceField, SelectField } from "../ChoiceField";
import { Facts, type Fact } from "../Facts";
import { Missing } from "../Missing";
import { FormPanel } from "../FormPanel";
import { MessageField } from "../review/MessageField";
import { SectionsField } from "../SectionsField";
import { TextField } from "../TextField";
import { useTexts } from "../Texts";
import { Button } from "../ui/button";

interface TypeFormProps {
  draft: TypeDraft;
  onChange: (draft: TypeDraft) => void;
  sections: readonly Choice[];
  /** It exists already: what kind it is can be read, but not changed. */
  isFixed?: boolean;
  submitLabel: string;
  /** Nothing is missing. */
  onReady: () => void;
}

/** What the group asks for, to whom, and who looks at it. It says what is missing, and goes there. */
export function TypeForm({ draft, onChange, sections, isFixed, submitLabel, onReady }: TypeFormProps) {
  const t = useTexts();
  const form = useRef<HTMLFormElement>(null);
  const [gap, setGap] = useState<TypeGap>();
  const change = (part: Partial<TypeDraft>) => {
    onChange(withChange(draft, part));
    setGap(undefined);
  };
  const missingIn = (field: string) => (gap && FIELD_OF[gap] === field ? t(`types.form.${gap}`) : undefined);
  const isSigned = draft.documentClass === "read-and-sign";

  function review() {
    const missing = typeGap(draft);
    setGap(missing);
    if (!missing) onReady();
    else form.current?.querySelector<HTMLElement>(`[data-field="${FIELD_OF[missing]}"] :is(input, textarea, button[role=checkbox])`)?.focus();
  }

  return (
    <form
      ref={form}
      noValidate
      className="grid items-start gap-6 desktop:grid-cols-2 desktop:gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        review();
      }}
    >
      <FormPanel>
        {isFixed ? <FixedKind draft={draft} /> : <KindFields draft={draft} onChange={change} />}
        <div data-field="name" className="flex flex-col gap-2">
          <TextField
            label={t("types.form.name")}
            value={draft.name}
            maxLength={NAME_LENGTH}
            isRequired
            isInvalid={missingIn("name") !== undefined}
            describedBy={missingIn("name") && "type-name-missing"}
            onChange={(name) => change({ name })}
          />
          <Missing id="type-name-missing" text={missingIn("name")} />
        </div>
        <div data-field="explanation">
          <MessageField
            label={t("types.form.explanation")}
            audience={t("types.form.explanation.where")}
            value={draft.explanation}
            maxLength={EXPLANATION_LENGTH}
            isRequired
            missing={missingIn("explanation")}
            onChange={(explanation) => change({ explanation })}
          />
        </div>
      </FormPanel>
      <FormPanel>
        <SectionsField
          label={t("types.form.who")}
          sections={withUnnamed(sections, draft.sectionIds, t("types.form.emptySection"))}
          isForAll={draft.isForAll}
          sectionIds={draft.sectionIds}
          missing={missingIn("sections")}
          onChange={change}
        />
        <CheckboxRow label={t("types.form.mandatory")} isChecked={draft.isMandatory} onChange={(isMandatory) => change({ isMandatory })} />
        <SelectField
          label={t(isSigned ? "types.form.requester" : "types.reviewer")}
          help={t(isSigned ? "types.form.requester.help" : draft.category === "medical" ? "types.form.reviewer.medical" : "types.form.reviewer.help")}
          options={reviewersFor(draft).map((id) => ({ id, label: t(`types.reviewer.${id}`) }))}
          value={draft.reviewer}
          onChange={(reviewer) => change({ reviewer })}
        />
        <SelectField
          label={t("types.validity")}
          help={isSigned && draft.answerKind === "yes-no" ? t("types.form.validity.consent") : undefined}
          options={validitiesFor(draft).map((id) => ({ id, label: t(`types.validity.${id}`) }))}
          value={draft.validity}
          onChange={(validity) => change({ validity })}
        />
      </FormPanel>
      <Button type="submit" variant="primary" size="lg" className="tablet:justify-self-start">
        {submitLabel}
      </Button>
    </form>
  );
}

/** The chosen sections the roster does not know, because there is nobody in them: they are not lost by editing. */
const withUnnamed = (sections: readonly Choice[], chosen: ReadonlySet<string>, name: string): Choice[] => [
  ...sections,
  ...[...chosen].filter((id) => !sections.some((section) => section.id === id)).map((id) => ({ id, name })),
];

function KindFields({ draft, onChange }: { draft: TypeDraft; onChange: (part: Partial<TypeDraft>) => void }) {
  const t = useTexts();
  return (
    <>
      <ChoiceField
        label={t("types.form.class")}
        help={t(draft.documentClass === "read-and-sign" ? "types.form.class.sign.help" : "types.form.class.provide.help")}
        options={(["provide", "read-and-sign"] as const).map((id) => ({ id, label: t(`types.class.${id}`) }))}
        value={draft.documentClass === "read-and-sign" ? "read-and-sign" : "provide"}
        onChange={(documentClass) => onChange({ documentClass })}
      />
      {draft.documentClass === "read-and-sign" ? (
        <ChoiceField
          label={t("types.answer")}
          help={t(`types.form.answer.${draft.answerKind}.help`)}
          options={(["acknowledge", "yes-no"] as const).map((id) => ({ id, label: t(`types.answer.${id}`) }))}
          value={draft.answerKind}
          onChange={(answerKind) => onChange({ answerKind })}
        />
      ) : (
        <ChoiceField
          label={t("types.category")}
          help={t(`types.form.category.${draft.category}.help`)}
          options={(["administrative", "medical"] as const).map((id) => ({ id, label: t(`types.category.${id}`) }))}
          value={draft.category}
          onChange={(category) => onChange({ category })}
        />
      )}
    </>
  );
}

function FixedKind({ draft: { documentClass, category, answerKind } }: { draft: TypeDraft }) {
  const t = useTexts();
  const facts: Fact[] = [
    { label: t("types.form.class"), value: t(`types.class.${documentClass}`) },
    documentClass === "read-and-sign"
      ? { label: t("types.answer"), value: t(`types.answer.${answerKind}`) }
      : { label: t("types.category"), value: t(`types.category.${category}`) },
  ];
  return (
    <div className="flex flex-col gap-3 border-b border-line pb-5 compact:gap-2">
      <Facts facts={facts} />
      <p className="text-small text-ink-soft">{t("types.form.fixed")}</p>
    </div>
  );
}
