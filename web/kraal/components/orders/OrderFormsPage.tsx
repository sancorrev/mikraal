"use client";

import { Plus, Shirt } from "lucide-react";
import type { Locale, Translate } from "@/lib/i18n";
import { orders } from "@/lib/orders";
import { formState } from "@/lib/orders/describe";
import { NEW_ORDER_FORM, orderFormHref } from "@/lib/orders/routes";
import type { OrderForm } from "@/lib/orders/types";
import { collected, dueDay } from "@/lib/payments/describe";
import { PAYMENTS } from "@/lib/payments/routes";
import { useResource } from "@/lib/use-resource";
import { DataTable, type Column } from "../DataTable";
import { KraalPage } from "../frame/KraalPage";
import { Meter } from "../Meter";
import { ResourceView } from "../states/ResourceView";
import { StateMessage } from "../states/StateMessage";
import { StatusChip } from "../StatusChip";
import { useTexts, useTextsLocale } from "../Texts";
import { Card } from "../ui/card";

/** What families can order, and how each one goes. Whoever orders nothing owes nothing. */
export function OrderFormsPage() {
  const t = useTexts();
  const locale = useTextsLocale();
  const [all, reload] = useResource(orders.list);
  return (
    <KraalPage title={t("orders.title")} trail={[{ label: t("nav.payments"), href: PAYMENTS }]} action={{ label: t("orders.new"), icon: Plus, href: NEW_ORDER_FORM }}>
      <ResourceView resource={all} onRetry={reload}>
        {(rows) => (
          <DataTable
            label={t("orders.title")}
            rows={rows}
            columns={columns(t, locale)}
            rowId={({ id }) => id}
            rowName={({ title }) => title}
            rowHref={({ id }) => orderFormHref(id)}
            inBrief={(form) => ({
              details: [{ text: t("orders.brief", { date: dueDay(form.orderBy, locale), orders: countOf(t, form.orders) }) }, { text: t("orders.paid.line", { amounts: collected(t, form, locale) }) }],
              statuses: [formState(t, form)],
            })}
            footer={rows.length === 1 ? t("orders.forms.one") : t("orders.forms.many", { count: rows.length })}
            empty={
              <Card>
                <StateMessage icon={Shirt} title={t("orders.empty.title")} text={t("orders.empty.text")} />
              </Card>
            }
          />
        )}
      </ResourceView>
    </KraalPage>
  );
}

export const countOf = (t: Translate, count: number) => (count === 1 ? t("orders.count.one") : t("orders.count.many", { count }));

const columns = (t: Translate, locale: Locale): Column<OrderForm>[] => [
  { id: "title", header: t("orders.form"), width: 13, cell: ({ title }) => <span className="text-strong">{title}</span> },
  { id: "until", header: t("orders.until"), width: 7.5, cell: ({ orderBy }) => dueDay(orderBy, locale) },
  { id: "orders", header: t("orders.placed"), width: 7, cell: (form) => form.orders },
  {
    id: "paid",
    header: t("orders.paid"),
    width: 13,
    cell: (form) => (
      <span className="flex max-w-[15rem] flex-col gap-1 py-1">
        <span className="tabular-nums">{collected(t, form, locale)}</span>
        <Meter value={form.paidCents} max={form.askedCents} tone="settled" />
      </span>
    ),
  },
  { id: "state", header: t("payments.state"), width: 11, cell: (form) => <StatusChip {...formState(t, form)} /> },
];
