import { Plus, X } from "lucide-react";
import type { Choice } from "@/lib/choices";
import { emptyItem, LENGTHS, MOST_ITEMS, type ItemDraft, type MissingInOrderForm, type OrderFormDraft } from "@/lib/orders/draft";
import { FormPanel } from "../FormPanel";
import { MessageField } from "../review/MessageField";
import { SectionsField } from "../SectionsField";
import { ShortField } from "../ShortField";
import { useTexts } from "../Texts";
import { Button } from "../ui/button";

interface OrderFormFieldsProps {
  draft: OrderFormDraft;
  onChange: (part: Partial<OrderFormDraft>) => void;
  missing: MissingInOrderForm | undefined;
  sections: readonly Choice[];
}

export function OrderFormFields({ draft, onChange, missing, sections }: OrderFormFieldsProps) {
  const t = useTexts();
  const missingIn = (field: string) => (missing?.field === field ? t(`orders.missing.${missing.gap}`) : undefined);
  return (
    <>
      <FormPanel>
        <ShortField field="title" label={t("orders.form.title")} value={draft.title} maxLength={LENGTHS.title} isRequired missing={missingIn("title")} onChange={(title) => onChange({ title })} />
        <div className="grid gap-4 tablet:grid-cols-2">
          <ShortField field="orderBy" type="date" label={t("orders.form.orderBy")} value={draft.orderBy} isRequired missing={missingIn("orderBy")} onChange={(orderBy) => onChange({ orderBy })} />
          <ShortField field="payBy" type="date" label={t("orders.form.payBy")} value={draft.payBy} isRequired missing={missingIn("payBy")} onChange={(payBy) => onChange({ payBy })} />
        </div>
        <SectionsField label={t("orders.form.sections")} sections={sections} isForAll={draft.isForAll} sectionIds={draft.sectionIds} missing={missingIn("sections")} onChange={onChange} />
        <MessageField label={t("orders.form.description")} rows={2} value={draft.description} maxLength={LENGTHS.description} onChange={(description) => onChange({ description })} />
      </FormPanel>
      <FormPanel>
        <Items items={draft.items} missingIn={missingIn} onChange={(items) => onChange({ items })} />
      </FormPanel>
    </>
  );
}

interface ItemsProps {
  items: readonly ItemDraft[];
  missingIn: (field: string) => string | undefined;
  onChange: (items: readonly ItemDraft[]) => void;
}

function Items({ items, missingIn, onChange }: ItemsProps) {
  const t = useTexts();
  const isOnly = items.length === 1;
  const change = (at: number, part: Partial<ItemDraft>) => onChange(items.map((item, n) => (n === at ? { ...item, ...part } : item)));
  return (
    <fieldset className="flex min-w-0 flex-col gap-4">
      <legend className="mb-3 text-strong">{t("orders.form.items")}</legend>
      <p className="text-small text-ink-soft">{t("orders.form.sizes.help")}</p>
      {items.map(({ id, name, price, sizes }, at) => (
        <div key={id} role="group" aria-label={name.trim() || t("orders.form.item.unnamed", { position: at + 1 })} className="flex items-start gap-2 border-b border-line pb-4">
          <div className="grid min-w-0 flex-1 gap-3 tablet:grid-cols-[minmax(0,5fr)_minmax(0,2fr)_minmax(0,6fr)]">
            <ShortField field={`name-${at}`} label={t("orders.form.item")} value={name} maxLength={LENGTHS.item} isRequired missing={missingIn(`name-${at}`)} onChange={(value) => change(at, { name: value })} />
            <ShortField field={`price-${at}`} label={t("orders.form.price")} inputMode="decimal" value={price} maxLength={8} isRequired missing={missingIn(`price-${at}`)} onChange={(value) => change(at, { price: value })} />
            <ShortField field={`sizes-${at}`} label={t("orders.form.sizes")} value={sizes} missing={missingIn(`sizes-${at}`)} onChange={(value) => change(at, { sizes: value })} />
          </div>
          {!isOnly && (
            <Button variant="ghost" size="icon" className="mt-7 compact:mt-6" aria-label={name.trim() ? t("orders.form.remove", { name: name.trim() }) : t("orders.form.remove.unnamed", { position: at + 1 })} onClick={() => onChange(items.filter((_, n) => n !== at))}>
              <X aria-hidden="true" strokeWidth={1.75} className="size-icon-sm" />
            </Button>
          )}
        </div>
      ))}
      {items.length < MOST_ITEMS && (
        <Button size="sm" className="self-start compact:min-h-button" onClick={() => onChange([...items, emptyItem()])}>
          <Plus aria-hidden="true" strokeWidth={1.75} className="size-icon-sm" />
          {t("orders.form.add")}
        </Button>
      )}
    </fieldset>
  );
}
