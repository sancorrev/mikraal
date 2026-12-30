import { Plus, X } from "lucide-react";
import type { MessageKey } from "@/lib/i18n";
import { euros } from "@/lib/money";
import { LENGTHS, MOST_PARTS, type FeeDraft, type FeeGap, type MissingInFee } from "@/lib/payments/fee-draft";
import type { FeeShare, SiblingDiscount } from "@/lib/payments/types";
import { CheckboxRow } from "../CheckboxRow";
import { FormPanel } from "../FormPanel";
import { SectionsField } from "../SectionsField";
import { ShortField } from "../ShortField";
import { useTexts, useTextsLocale } from "../Texts";
import { Button } from "../ui/button";
import { discountOf } from "./SidePanels";

export interface SectionChoice {
  id: string;
  name: string;
}

const GAPS: Readonly<Record<FeeGap, MessageKey>> = {
  "no-title": "payments.missing.title",
  "no-amount": "payments.missing.amount",
  "no-sections": "fees.form.no-sections",
  "no-date": "payments.missing.date",
  "past-date": "payments.missing.past",
  "date-order": "fees.form.date-order",
};

interface FeeFieldsProps {
  draft: FeeDraft;
  onChange: (part: Partial<FeeDraft>) => void;
  missing: MissingInFee | undefined;
  sections: readonly SectionChoice[];
  siblingDiscount: SiblingDiscount;
  /** How much falls in each date, once the server has said it. */
  parts: FeeShare["instalments"] | undefined;
}

export function FeeFields({ draft, onChange, missing, sections, siblingDiscount, parts }: FeeFieldsProps) {
  const t = useTexts();
  const missingIn = (field: string) => (missing?.field === field ? t(GAPS[missing.gap]) : undefined);
  return (
    <>
      <FormPanel>
        <div className="grid gap-4 tablet:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
          <ShortField
            field="title"
            label={t("payments.title")}
            help={t("payments.ask.privacy")}
            value={draft.title}
            maxLength={LENGTHS.title}
            isRequired
            missing={missingIn("title")}
            onChange={(title) => onChange({ title })}
          />
          <ShortField field="amount" label={t("fees.form.amount")} inputMode="decimal" value={draft.amount} isRequired missing={missingIn("amount")} onChange={(amount) => onChange({ amount })} />
        </div>
        <SectionsField label={t("fees.form.sections")} sections={sections} isForAll={draft.isForAll} sectionIds={draft.sectionIds} missing={missingIn("sections")} onChange={onChange} />
      </FormPanel>
      <FormPanel>
        <Dates dates={draft.dates} onChange={(dates) => onChange({ dates })} missingIn={missingIn} parts={parts} />
        <CheckboxRow
          label={t("fees.form.discount", { discount: discountOf(t, siblingDiscount) })}
          isChecked={draft.siblingDiscount}
          onChange={(isChecked) => onChange({ siblingDiscount: isChecked })}
        />
      </FormPanel>
    </>
  );
}

interface DatesProps {
  dates: readonly string[];
  onChange: (dates: readonly string[]) => void;
  missingIn: (field: string) => string | undefined;
  parts: FeeShare["instalments"] | undefined;
}

/** In one payment or in several, each with its day. The cents that are left over go in the first ones. */
function Dates({ dates, onChange, missingIn, parts }: DatesProps) {
  const t = useTexts();
  const locale = useTextsLocale();
  const isOne = dates.length === 1;
  return (
    <fieldset className="flex min-w-0 flex-col gap-3">
      <legend className="mb-3 text-strong">{isOne ? t("fees.form.parts.one") : t("fees.form.parts.many", { count: dates.length })}</legend>
      {dates.map((date, at) => (
        <div key={at} className="flex flex-wrap items-end gap-x-2">
          <div className="max-tablet:grow max-tablet:basis-[11rem] tablet:w-[11rem]">
            <ShortField
              field={`date-${at}`}
              label={isOne ? t("fees.form.date") : t("fees.form.part", { position: at + 1 })}
              type="date"
              value={date}
              isRequired
              missing={missingIn(`date-${at}`)}
              onChange={(value) => onChange(dates.map((one, n) => (n === at ? value : one)))}
            />
          </div>
          <span className="flex min-h-control min-w-[4rem] items-center text-strong tabular-nums">{parts?.[at] && euros(parts[at].amountCents, locale)}</span>
          {!isOne && (
            <Button variant="ghost" size="icon" aria-label={t("fees.form.removePart", { position: at + 1 })} onClick={() => onChange(dates.filter((_, n) => n !== at))}>
              <X aria-hidden="true" strokeWidth={1.75} className="size-icon-sm" />
            </Button>
          )}
        </div>
      ))}
      {dates.length < MOST_PARTS && (
        <Button size="sm" className="self-start compact:min-h-button" onClick={() => onChange([...dates, ""])}>
          <Plus aria-hidden="true" strokeWidth={1.75} className="size-icon-sm" />
          {t("fees.form.addPart")}
        </Button>
      )}
    </fieldset>
  );
}
