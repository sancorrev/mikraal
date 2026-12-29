"use client";

import { Plus, Trash2 } from "lucide-react";
import { EMPTY_CONTACT, EMPTY_ITEM, LIMITS, withAnswer, withExtra } from "@/lib/health/adjustment";
import { answerOf, extraOf, fieldIdOf, isDetail, isList, type BlockId, type ExtraBlock } from "@/lib/health/blocks";
import type { HealthAnswer, HealthContent, HealthField } from "@/lib/health/types";
import { relationshipText } from "@/lib/relationship";
import { FilterChips } from "../FilterChips";
import { TextField } from "../TextField";
import { useTexts } from "../Texts";
import { Button } from "../ui/button";

interface EditorProps {
  content: HealthContent;
  onChange: (content: HealthContent) => void;
  /** Something is missing in this block: said by the element with this id. */
  gapId?: string;
}

interface BlockEditorProps extends EditorProps {
  block: BlockId;
  label: string;
  fields: readonly HealthField[];
}

/** Corrects one block: its answer and, with a «yes», what the family wrote. */
export function BlockEditor({ block, label, fields, ...editor }: BlockEditorProps) {
  if (block === "emergencyContacts") return <ContactsEditor {...editor} />;
  if (!isList(block) && !isDetail(block) && fields.find(({ id }) => id === fieldIdOf(block))?.kind === "text") {
    return <TextEditor {...editor} block={block} label={label} />;
  }
  return (
    <>
      <AnswerChoice
        label={label}
        value={answerOf(editor.content, block) ?? "unanswered"}
        onChange={(answer) => editor.onChange(withAnswer(editor.content, block, answer))}
      />
      {answerOf(editor.content, block) === "yes" && <Written {...editor} block={block} />}
    </>
  );
}

function Written({ block, content, onChange, gapId }: EditorProps & { block: BlockId }) {
  const t = useTexts();
  if (block === "allergies") return <AllergiesEditor content={content} onChange={onChange} gapId={gapId} />;
  if (block === "medication") return <MedicationEditor content={content} onChange={onChange} gapId={gapId} />;
  if (!isDetail(block)) return null;
  return (
    <TextField
      label={t("health.details")}
      isLong
      isRequired
      maxLength={LIMITS.details}
      value={content[block].details ?? ""}
      isInvalid={gapId !== undefined}
      describedBy={gapId}
      onChange={(details) => onChange({ ...content, [block]: { ...content[block], details } })}
    />
  );
}

/** «Sin contestar» is one of the three, with its own words: it is not the same as «No». */
function AnswerChoice({ label, value, onChange }: { label: string; value: HealthAnswer; onChange: (answer: HealthAnswer) => void }) {
  const t = useTexts();
  const options = (["yes", "no", "unanswered"] as const).map((id) => ({ id, label: t(`health.${id}`) }));
  return <FilterChips look="answer" label={label} options={options} value={value} onChange={onChange} />;
}

/** The answer to a question of the group that is a text. Left empty, it stays unanswered. */
function TextEditor({ block, label, content, onChange }: EditorProps & { block: ExtraBlock; label: string }) {
  return (
    <TextField
      label={label}
      isLong
      maxLength={LIMITS.details}
      value={extraOf(content, block)?.text ?? ""}
      onChange={(text) => onChange(withExtra(content, block, { text }))}
    />
  );
}

function AllergiesEditor({ content, onChange, gapId }: EditorProps) {
  const t = useTexts();
  return (
    <ItemsEditor
      items={content.allergies.items}
      empty={EMPTY_ITEM.allergies}
      most={LIMITS.items}
      nameOf={({ what }) => what}
      addLabel={t("health.addAllergy")}
      onChange={(items) => onChange({ ...content, allergies: { ...content.allergies, items } })}
    >
      {({ what, reaction = "", action = "" }, change) => (
        <>
          <TextField label={t("health.what")} isRequired maxLength={LIMITS.what} value={what} isInvalid={gapId !== undefined && !what.trim()} describedBy={gapId} onChange={(value) => change({ what: value })} />
          <TextField label={t("health.reaction")} isLong maxLength={LIMITS.reaction} value={reaction} onChange={(value) => change({ reaction: value })} />
          <TextField label={t("health.action")} isLong maxLength={LIMITS.action} value={action} onChange={(value) => change({ action: value })} />
        </>
      )}
    </ItemsEditor>
  );
}

function MedicationEditor({ content, onChange, gapId }: EditorProps) {
  const t = useTexts();
  return (
    <ItemsEditor
      items={content.medication.items}
      empty={EMPTY_ITEM.medication}
      most={LIMITS.items}
      nameOf={({ name }) => name}
      addLabel={t("health.addMedicine")}
      onChange={(items) => onChange({ ...content, medication: { ...content.medication, items } })}
    >
      {({ name, dose = "", schedule = "", carriesIt }, change) => (
        <>
          <TextField label={t("health.medicine")} isRequired maxLength={LIMITS.medicine} value={name} isInvalid={gapId !== undefined && !name.trim()} describedBy={gapId} onChange={(value) => change({ name: value })} />
          <TextField label={t("health.dose")} maxLength={LIMITS.dose} value={dose} onChange={(value) => change({ dose: value })} />
          <TextField label={t("health.schedule")} isLong maxLength={LIMITS.schedule} value={schedule} onChange={(value) => change({ schedule: value })} />
          <div className="flex flex-col gap-2">
            <p className="text-small">{t("health.carriesIt")}</p>
            <FilterChips
              look="answer"
              label={t("health.carriesIt")}
              options={(["yes", "no"] as const).map((id) => ({ id, label: t(`health.${id}`) }))}
              value={carriesIt ? "yes" : "no"}
              onChange={(value) => change({ carriesIt: value === "yes" })}
            />
          </div>
        </>
      )}
    </ItemsEditor>
  );
}

function ContactsEditor({ content, onChange, gapId }: EditorProps) {
  const t = useTexts();
  return (
    <ItemsEditor
      items={content.emergencyContacts}
      empty={EMPTY_CONTACT}
      most={LIMITS.contacts}
      nameOf={({ name }) => name}
      addLabel={t("health.addContact")}
      onChange={(emergencyContacts) => onChange({ ...content, emergencyContacts })}
    >
      {({ name, phone, relationship = "" }, change) => (
        <>
          <TextField label={t("health.contactName")} isRequired maxLength={LIMITS.contactName} value={name} isInvalid={gapId !== undefined && !name.trim()} describedBy={gapId} onChange={(value) => change({ name: value })} />
          <TextField label={t("health.phone")} type="tel" isRequired maxLength={LIMITS.phone} value={phone} isInvalid={gapId !== undefined && phone.trim().length < LIMITS.shortestPhone} describedBy={gapId} onChange={(value) => change({ phone: value })} />
          <TextField
            label={t("health.relationship")}
            maxLength={LIMITS.relationship}
            value={relationshipText(t, relationship) ?? relationship}
            onChange={(value) => change({ relationship: value })}
          />
        </>
      )}
    </ItemsEditor>
  );
}

interface ItemsEditorProps<T> {
  items: readonly T[];
  empty: T;
  /** The most the contract takes. */
  most: number;
  nameOf: (item: T) => string;
  addLabel: string;
  onChange: (items: T[]) => void;
  children: (item: T, change: (part: Partial<T>) => void) => React.ReactNode;
}

/** Several things of the same kind: each one is corrected or taken away, and there may be room for another. */
function ItemsEditor<T>({ items, empty, most, nameOf, addLabel, onChange, children }: ItemsEditorProps<T>) {
  const t = useTexts();
  return (
    <div className="flex flex-col items-start gap-4">
      <ul className="flex w-full flex-col gap-5">
        {items.map((item, at) => (
          <li key={at} className="flex flex-col items-start gap-2">
            <div className="flex w-full flex-col gap-2">{children(item, (part) => onChange(items.map((one, i) => (i === at ? { ...one, ...part } : one))))}</div>
            <Button size="sm" onClick={() => onChange(items.filter((_, i) => i !== at))}>
              <Trash2 aria-hidden="true" strokeWidth={1.75} className="size-icon-md compact:size-icon-sm" />
              {nameOf(item).trim() ? t("health.remove", { name: nameOf(item) }) : t("health.removeEmpty")}
            </Button>
          </li>
        ))}
      </ul>
      {items.length < most && (
        <Button size="sm" onClick={() => onChange([...items, empty])}>
          <Plus aria-hidden="true" strokeWidth={1.75} className="size-icon-md compact:size-icon-sm" />
          {addLabel}
        </Button>
      )}
    </div>
  );
}
