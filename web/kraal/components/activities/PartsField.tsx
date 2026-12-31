import { Plus, X } from "lucide-react";
import { MOST_PARTS, partAdded, partRemoved, totalOf, type PartDraft } from "@/lib/activities/parts";
import { euros } from "@/lib/money";
import { ShortField } from "../ShortField";
import { useTexts, useTextsLocale } from "../Texts";
import { Button } from "../ui/button";
import { Missing } from "../Missing";

interface PartsFieldProps {
  price: string;
  parts: readonly PartDraft[];
  missingIn: (field: string) => string | undefined;
  onChange: (parts: readonly PartDraft[]) => void;
}

/** In parts, each with its day and how much; whoever wants can always pay all of it at once. */
export function PartsField({ price, parts, missingIn, onChange }: PartsFieldProps) {
  const t = useTexts();
  const locale = useTextsLocale();
  const add = (label: string) => (
    <Button size="sm" className="self-start compact:min-h-button" onClick={() => onChange(partAdded(parts, price))}>
      <Plus aria-hidden="true" strokeWidth={1.75} className="size-icon-sm" />
      {label}
    </Button>
  );
  if (parts.length === 0) return add(t("activities.form.parts.split"));
  const change = (at: number, part: Partial<PartDraft>) => onChange(parts.map((one, n) => (n === at ? { ...one, ...part } : one)));
  return (
    <fieldset data-field="parts" className="flex min-w-0 flex-col gap-3">
      <legend className="mb-3 text-strong">{t("activities.form.parts", { count: parts.length })}</legend>
      {parts.map(({ date, amount }, at) => (
        <div key={at} className="flex flex-wrap items-start gap-2">
          <div className="max-tablet:grow max-tablet:basis-[11rem] tablet:w-[11rem]">
            <ShortField
              field={`part-date-${at}`}
              type="date"
              label={t("activities.form.parts.date", { position: at + 1 })}
              value={date}
              isRequired
              missing={missingIn(`part-date-${at}`)}
              onChange={(value) => change(at, { date: value })}
            />
          </div>
          <div className="min-w-0 grow basis-[5rem] tablet:max-w-[7rem]">
            <ShortField
              field={`part-amount-${at}`}
              inputMode="decimal"
              label={t("activities.form.parts.amount")}
              value={amount}
              maxLength={8}
              isRequired
              missing={missingIn(`part-amount-${at}`)}
              onChange={(value) => change(at, { amount: value })}
            />
          </div>
          <Button variant="ghost" size="icon" className="mt-7 compact:mt-6" aria-label={t("activities.form.parts.remove", { position: at + 1 })} onClick={() => onChange(partRemoved(parts, at, price))}>
            <X aria-hidden="true" strokeWidth={1.75} className="size-icon-sm" />
          </Button>
        </div>
      ))}
      {parts.length < MOST_PARTS && add(t("activities.form.parts.add"))}
      <Missing id="parts-missing" text={missingIn("parts")} />
      <p className="text-small text-ink-soft">{t("activities.form.parts.total", { total: euros(totalOf(parts), locale) })}</p>
    </fieldset>
  );
}
