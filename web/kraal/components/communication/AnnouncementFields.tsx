import { whom } from "@/lib/communication/describe";
import { LENGTHS, type AnnouncementDraft, type MissingInAnnouncement } from "@/lib/communication/draft";
import type { Announcement, WritesFor } from "@/lib/communication/types";
import { CheckboxRow } from "../CheckboxRow";
import { Facts } from "../Facts";
import { FormPanel } from "../FormPanel";
import { MessageField } from "../review/MessageField";
import { SectionsField } from "../SectionsField";
import { ShortField } from "../ShortField";
import { useTexts, useTextsLocale } from "../Texts";

interface PanelProps {
  draft: AnnouncementDraft;
  onChange: (part: Partial<AnnouncementDraft>) => void;
  missing: MissingInAnnouncement | undefined;
}

const textOf = (t: ReturnType<typeof useTexts>, missing: PanelProps["missing"], field: MissingInAnnouncement["field"]) =>
  missing?.field === field ? t(`board.form.${missing.gap}`) : undefined;

/** What the families read. `files` is the field of the attachments. */
export function WhatPanel({ draft, onChange, missing, files }: PanelProps & { files: React.ReactNode }) {
  const t = useTexts();
  const missingIn = (field: MissingInAnnouncement["field"]) => textOf(t, missing, field);
  return (
    <FormPanel>
      <ShortField field="title" label={t("board.form.title")} value={draft.title} maxLength={LENGTHS.title} isRequired missing={missingIn("title")} onChange={(title) => onChange({ title })} />
      <div className="grid gap-4 tablet:grid-cols-[2fr_1fr_1fr]">
        <ShortField field="date" type="date" label={t("board.form.date")} help={t("board.form.date.help")} value={draft.date} isRequired missing={missingIn("date")} onChange={(date) => onChange({ date })} />
        <ShortField field="startTime" type="time" label={t("board.form.start")} value={draft.startTime} missing={missingIn("startTime")} onChange={(startTime) => onChange({ startTime })} />
        <ShortField field="endTime" type="time" label={t("board.form.end")} value={draft.endTime} missing={missingIn("endTime")} onChange={(endTime) => onChange({ endTime })} />
      </div>
      <ShortField field="place" label={t("board.form.place")} value={draft.place} maxLength={LENGTHS.place} missing={undefined} onChange={(place) => onChange({ place })} />
      <div data-field="text">
        <MessageField label={t("board.form.text")} rows={7} value={draft.text} maxLength={LENGTHS.text} audience={t("board.form.care")} isRequired missing={missingIn("text")} onChange={(text) => onChange({ text })} />
      </div>
      {files}
    </FormPanel>
  );
}

/** Whom it is for and what is asked of them. Whoever has already received it was told on those terms. */
export function WhomPanel({ draft, onChange, missing, writesFor, published }: PanelProps & { writesFor: WritesFor; published: Announcement | undefined }) {
  const t = useTexts();
  const locale = useTextsLocale();
  const { allSections, sections } = writesFor;
  const [only, ...others] = sections;
  const isOneSection = !allSections && only !== undefined && others.length === 0;
  return (
    <FormPanel>
      {published ? (
        <div className="flex flex-col gap-2">
          <Facts facts={[{ label: t("board.whom"), value: whom(t, published, locale) }, { label: t("board.reading"), value: t(published.requestConfirmation ? "board.asks" : "board.asksNot") }]} />
          <p className="text-small text-ink-soft">{t("board.form.fixed")}</p>
        </div>
      ) : (
        <>
          {isOneSection ? (
            <Facts facts={[{ label: t("board.whom"), value: only.name }]} />
          ) : (
            <SectionsField
              label={t("board.whom")}
              sections={sections}
              isForAll={draft.isForAll}
              sectionIds={draft.sectionIds}
              canBeForAll={allSections}
              missing={textOf(t, missing, "sections")}
              onChange={onChange}
            />
          )}
          <div className="flex flex-col">
            <CheckboxRow label={t("board.form.confirm")} isChecked={draft.asksToConfirm} onChange={(asksToConfirm) => onChange({ asksToConfirm })} />
            <p className="text-small text-ink-soft">{t("board.form.confirm.help")}</p>
          </div>
        </>
      )}
      {!published?.reminderSentAt && (
        <div className="tablet:max-w-[16rem]">
          <ShortField
            field="reminderOn"
            type="date"
            label={t("board.form.reminder")}
            help={t("board.form.reminder.help")}
            value={draft.reminderOn}
            missing={textOf(t, missing, "reminderOn")}
            onChange={(reminderOn) => onChange({ reminderOn })}
          />
        </div>
      )}
    </FormPanel>
  );
}
