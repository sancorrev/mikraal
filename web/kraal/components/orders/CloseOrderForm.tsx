import { useState } from "react";
import { orders } from "@/lib/orders";
import type { ClosingCancels, OrderForm } from "@/lib/orders/types";
import { SelectField } from "../ChoiceField";
import { DecisionForm } from "../review/DecisionForm";
import { useTexts } from "../Texts";

const CANCELS = ["none", "unpaid", "all"] as const satisfies readonly ClosingCancels[];

/** Nobody orders any more. What was already ordered stands, unless it is said here. */
export function CloseOrderForm({ form: { id, title, orders: placed }, onDone }: { form: OrderForm; onDone: (text: string) => void }) {
  const t = useTexts();
  const [cancel, setCancel] = useState<ClosingCancels>("none");
  return (
    <DecisionForm
      title={t("orders.close.title", { title })}
      description={t("orders.close.text")}
      confirmLabel={t("orders.close")}
      onConfirm={() => orders.close(id, cancel)}
      onDone={() => onDone(t(`orders.close.done.${cancel}`))}
    >
      {placed > 0 && (
        <SelectField
          label={t("orders.close.what")}
          help={t(`orders.close.${cancel}.help`)}
          options={CANCELS.map((one) => ({ id: one, label: t(`orders.close.${one}`) }))}
          value={cancel}
          onChange={setCancel}
        />
      )}
    </DecisionForm>
  );
}
