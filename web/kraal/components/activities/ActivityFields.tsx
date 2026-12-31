import { LENGTHS, OFFER_HOURS, takesSignUps, TYPES, type ActivityDraft } from "@/lib/activities/draft";
import { forWhomFirst } from "@/lib/activities/describe";
import type { Activity, ManagesFor } from "@/lib/activities/types";
import { centsOf } from "@/lib/money";
import { CheckboxRow } from "../CheckboxRow";
import { ChoiceField, SelectField } from "../ChoiceField";
import { Facts } from "../Facts";
import { FormPanel } from "../FormPanel";
import { MessageField } from "../review/MessageField";
import { SectionsField } from "../SectionsField";
import { useTexts, useTextsLocale } from "../Texts";
import { ShortField } from "../ShortField";
import { PartsField } from "./PartsField";

interface PanelProps {
  draft: ActivityDraft;
  onChange: (part: Partial<ActivityDraft>) => void;
  /** What is missing in a field, once it has been tried to save without it. */
  missingIn: (field: string) => string | undefined;
}

interface ActivityFieldsProps extends PanelProps {
  managesFor: ManagesFor;
  /** The families already see it: what they were told cannot be changed. */
  published: Activity | undefined;
}

export function ActivityFields({ managesFor, published, ...panel }: ActivityFieldsProps) {
  return (
    <>
      <WhatPanel {...panel} managesFor={managesFor} published={published} />
      <WhenPanel {...panel} />
      {panel.draft.type !== "council" && <SignUpPanel {...panel} isFixed={published?.signUp !== undefined} isPublished={published !== undefined} />}
    </>
  );
}

function WhatPanel({ draft, onChange, missingIn, managesFor, published }: ActivityFieldsProps) {
  const t = useTexts();
  const isCouncil = draft.type === "council";
  return (
    <FormPanel>
      {published ? (
        <FixedKind activity={published} />
      ) : (
        <>
          <SelectField
            label={t("activities.form.type")}
            help={isCouncil ? t("activities.form.type.council") : undefined}
            options={TYPES.map((id) => ({ id, label: t(`activities.type.${id}`) }))}
            value={draft.type}
            onChange={(type) => onChange({ type })}
          />
          <Whom draft={draft} managesFor={managesFor} missing={missingIn("sections")} onChange={onChange} />
        </>
      )}
      <ShortField field="title" label={t("activities.form.title")} value={draft.title} maxLength={LENGTHS.title} isRequired missing={missingIn("title")} onChange={(title) => onChange({ title })} />
      <MessageField
        label={t("activities.form.description")}
        audience={t(isCouncil ? "activities.form.description.kraal" : "activities.form.description.where")}
        rows={3}
        value={draft.description}
        maxLength={LENGTHS.description}
        onChange={(description) => onChange({ description })}
      />
      <MessageField label={t("activities.form.bring")} rows={2} value={draft.whatToBring} maxLength={LENGTHS.whatToBring} onChange={(whatToBring) => onChange({ whatToBring })} />
    </FormPanel>
  );
}

/** With just one section there is nothing to choose: it is said. */
function Whom({ draft, managesFor: { allSections, sections }, missing, onChange }: Pick<PanelProps, "draft" | "onChange"> & { managesFor: ManagesFor; missing: string | undefined }) {
  const t = useTexts();
  const [only, ...others] = sections;
  if (!allSections && only && others.length === 0) return <Facts facts={[{ label: t("activities.facts.for"), value: only.name }]} />;
  return (
    <SectionsField
      label={t("activities.form.who")}
      sections={sections}
      isForAll={draft.isForAll}
      sectionIds={draft.sectionIds}
      canBeForAll={allSections}
      missing={missing}
      onChange={onChange}
    />
  );
}

function FixedKind({ activity }: { activity: Activity }) {
  const t = useTexts();
  const locale = useTextsLocale();
  return (
    <div className="flex flex-col gap-3 border-b border-line pb-5 compact:gap-2">
      <Facts
        facts={[
          { label: t("activities.form.type"), value: t(`activities.type.${activity.type}`) },
          { label: t("activities.facts.for"), value: forWhomFirst(t, activity, locale) },
          ...(activity.signUp ? [{ label: t("activities.form.signUp"), value: t("common.yes") }] : []),
        ]}
      />
      <p className="text-small text-ink-soft">{t("activities.form.fixed")}</p>
    </div>
  );
}

function WhenPanel({ draft, onChange, missingIn }: PanelProps) {
  const t = useTexts();
  return (
    <FormPanel>
      <h2 className="text-strong">{t("activities.form.when")}</h2>
      <div className="@container">
        <div className="grid gap-4 @min-[18rem]:grid-cols-2 @min-[38rem]:grid-cols-4">
          <ShortField field="startDate" type="date" label={t("activities.form.startDate")} value={draft.startDate} isRequired missing={missingIn("startDate")} onChange={(startDate) => onChange({ startDate })} />
          <ShortField field="startTime" type="time" label={t("activities.form.startTime")} value={draft.startTime} missing={missingIn("startTime")} onChange={(startTime) => onChange({ startTime })} />
          <ShortField field="endDate" type="date" label={t("activities.form.endDate")} value={draft.endDate} isRequired missing={missingIn("endDate")} onChange={(endDate) => onChange({ endDate })} />
          <ShortField field="endTime" type="time" label={t("activities.form.endTime")} value={draft.endTime} missing={missingIn("endTime")} onChange={(endTime) => onChange({ endTime })} />
        </div>
      </div>
      <ShortField field="place" label={t("activities.form.place")} value={draft.place} maxLength={LENGTHS.place} isRequired={takesSignUps(draft)} missing={missingIn("place")} onChange={(place) => onChange({ place })} />
    </FormPanel>
  );
}

function SignUpPanel({ draft, onChange, missingIn, isFixed, isPublished }: PanelProps & { isFixed: boolean; isPublished: boolean }) {
  const t = useTexts();
  return (
    <FormPanel>
      {isFixed ? (
        <h2 className="text-strong">{t("activities.form.signUp")}</h2>
      ) : (
        <div className="flex flex-col gap-1">
          <CheckboxRow label={t("activities.form.takesSignUps")} isChecked={draft.takesSignUps} onChange={(isTaken) => onChange({ takesSignUps: isTaken })} />
          {isPublished && <p className="text-small text-ink-soft">{t("activities.form.takesSignUps.later")}</p>}
        </div>
      )}
      {draft.takesSignUps && (
        <>
          <div className="grid gap-4 tablet:grid-cols-3">
            <ShortField field="until" type="date" label={t("activities.form.until")} help={t("activities.form.until.help")} value={draft.until} missing={missingIn("until")} onChange={(until) => onChange({ until })} />
            <ShortField field="places" inputMode="numeric" label={t("activities.form.places")} help={t("activities.form.places.help")} value={draft.places} maxLength={4} missing={missingIn("places")} onChange={(places) => onChange({ places })} />
            <ShortField field="price" inputMode="decimal" label={t("activities.form.price")} help={t("activities.form.price.help")} value={draft.price} maxLength={8} missing={missingIn("price")} onChange={(price) => onChange({ price })} />
          </div>
          {Boolean(centsOf(draft.price)) && <PartsField price={draft.price} parts={draft.parts} missingIn={missingIn} onChange={(parts) => onChange({ parts })} />}
          {draft.places.trim() && <Line draft={draft} onChange={onChange} />}
          <MessageField
            label={t("activities.form.details")}
            audience={t("activities.form.details.where")}
            rows={2}
            value={draft.details}
            maxLength={LENGTHS.details}
            onChange={(details) => onChange({ details })}
          />
        </>
      )}
    </FormPanel>
  );
}

/** Who goes next when somebody leaves: it only matters with a limit of places. */
function Line({ draft: { waitlist, offerHours }, onChange }: Pick<PanelProps, "draft" | "onChange">) {
  const t = useTexts();
  // One written elsewhere may give another time: it is not lost by editing.
  const hours = [...new Set([...OFFER_HOURS, offerHours])].sort((a, b) => a - b);
  return (
    <div className="grid gap-4 tablet:grid-cols-2">
      <ChoiceField
        label={t("activities.form.waitlist")}
        help={t(`activities.form.waitlist.${waitlist}.help`)}
        options={(["arrival", "coordination"] as const).map((id) => ({ id, label: t(`activities.form.waitlist.${id}`) }))}
        value={waitlist}
        onChange={(id) => onChange({ waitlist: id })}
      />
      <SelectField
        label={t("activities.form.offerHours")}
        options={hours.map((count) => ({ id: String(count), label: t("activities.form.offerHours.hours", { count }) }))}
        value={String(offerHours)}
        onChange={(value) => onChange({ offerHours: Number(value) })}
      />
    </div>
  );
}
