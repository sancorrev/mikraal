import { Search, Shirt } from "lucide-react";
import { useState } from "react";
import { EVERY, type Option } from "@/lib/choices";
import type { Locale, Translate } from "@/lib/i18n";
import { euros } from "@/lib/money";
import { orders as desk } from "@/lib/orders";
import { isIn, linesOf, ORDER_FILTERS, orderState, type OrderFilter } from "@/lib/orders/describe";
import type { Order } from "@/lib/orders/types";
import { nameOf } from "@/lib/payments/describe";
import { paymentHref } from "@/lib/payments/routes";
import { decide } from "@/lib/requests/overtaken";
import type { Selection } from "@/lib/selection";
import { useAction } from "@/lib/use-action";
import { DataTable, type Column } from "../DataTable";
import { FilterSelect } from "../FilterSelect";
import { ProblemText } from "../ProblemText";
import { DecisionForm } from "../review/DecisionForm";
import { ReviewDialog } from "../review/ReviewDialog";
import type { SelectionDone } from "../SelectionDock";
import { StateMessage } from "../states/StateMessage";
import { StatusChip } from "../StatusChip";
import { useTexts, useTextsLocale } from "../Texts";
import { Toolbar } from "../Toolbar";
import { Avatar } from "../ui/avatar";
import { Button } from "../ui/button";
import { Card } from "../ui/card";
import { countOf } from "./OrderFormsPage";

interface OrdersTableProps {
  formId: string;
  orders: readonly Order[];
  onChanged: () => void;
}

/** Who ordered what. They are handed over many at once; opening one leads to its payment. */
export function OrdersTable({ formId, orders, onChanged }: OrdersTableProps) {
  const t = useTexts();
  const locale = useTextsLocale();
  const [filter, setFilter] = useState<OrderFilter | typeof EVERY>(EVERY);
  const [selected, setSelected] = useState<Selection>(new Set());
  const [cancelling, setCancelling] = useState<Order>();
  const [done, setDone] = useState<SelectionDone>();
  const rows = filter === EVERY ? orders : orders.filter((order) => isIn(filter, order));

  const settle = (text: string) => {
    setSelected(new Set());
    setDone({ text, onClose: () => setDone(undefined) });
    onChanged();
  };
  const handing = useAction(async (ids: readonly string[], delivered: boolean) => {
    await desk.deliver(formId, ids, delivered);
    const which = ids.length === 1 ? "one" : "many";
    settle(t(delivered ? `orders.deliver.done.${which}` : `orders.undeliver.done.${which}`, { count: ids.length }));
  });

  if (orders.length === 0) {
    return (
      <Card>
        <StateMessage icon={Shirt} title={t("orders.nobody.title")} text={t("orders.nobody.text")} />
      </Card>
    );
  }
  return (
    <>
      <Toolbar>
        <FilterSelect label={t("orders.filter")} options={filterOptions(t)} value={filter} every={EVERY} onChange={setFilter} />
      </Toolbar>
      <DataTable
        label={t("orders.who")}
        rows={rows}
        columns={columns(t, locale)}
        rowId={({ id }) => id}
        rowName={({ member }) => nameOf(member)}
        rowHref={({ paymentId }) => paymentHref(paymentId)}
        inBrief={(order) => ({
          lead: <Avatar name={nameOf(order.member)} />,
          aside: euros(order.totalCents, locale),
          details: [{ text: linesOf(t, order) }],
          statuses: [orderState(t, order)],
        })}
        selection={{
          selected,
          onChange: (next) => {
            setSelected(next);
            setDone(undefined);
          },
          done,
          countLabel: (count) => (count === 1 ? t("orders.selected.one") : t("orders.selected.many", { count })),
          actions: (ids, main) => {
            // A cancelled one is not handed over.
            const chosen = orders.filter(({ id, status }) => ids.includes(id) && status !== "cancelled");
            const waiting = chosen.filter(({ status }) => status === "placed");
            const isUndoing = chosen.length > 0 && waiting.length === 0;
            const which = (isUndoing ? chosen : waiting).map(({ id }) => id);
            const [only, ...others] = waiting;
            return (
              <>
                <Button size="sm" variant={main} aria-disabled={which.length === 0 || handing.isBusy} onClick={() => which.length > 0 && void handing.run(which, !isUndoing)}>
                  {t(handing.isBusy ? "common.busy" : isUndoing ? "orders.undeliver" : "orders.deliver")}
                </Button>
                {only && others.length === 0 && ids.length === 1 && (
                  <Button size="sm" variant="ghost" onClick={() => setCancelling(only)}>
                    {t("orders.cancel")}
                  </Button>
                )}
              </>
            );
          },
        }}
        footer={countOf(t, rows.length)}
        empty={
          <Card>
            <StateMessage icon={Search} title={t("orders.none.title")} text={t("orders.none.text")} />
          </Card>
        }
      />
      <ProblemText problem={handing.problem} />
      <ReviewDialog isOpen={cancelling !== undefined} onOpenChange={() => setCancelling(undefined)}>
        {cancelling && (
          <CancelOrder
            order={cancelling}
            onDone={(text) => {
              setCancelling(undefined);
              settle(text);
            }}
            onOvertaken={() => {
              setCancelling(undefined);
              setSelected(new Set());
              onChanged();
            }}
          />
        )}
      </ReviewDialog>
    </>
  );
}

const CHANGED: ReadonlySet<string> = new Set(["order-not-editable"]);

function CancelOrder({ order, onDone, onOvertaken }: { order: Order; onDone: (text: string) => void; onOvertaken: () => void }) {
  const t = useTexts();
  const name = nameOf(order.member);
  const how = order.paymentStatus === "paid" ? "paid" : order.paymentStatus === "in-review" ? "in-review" : "unpaid";
  return (
    <DecisionForm
      title={t("orders.cancel.title", { name })}
      description={t(`orders.cancel.${how}`)}
      confirmLabel={t("orders.cancel")}
      backLabel={t("payment.cancel.back")}
      onConfirm={() => decide(() => desk.cancel(order.id), async () => t("orders.cancel.changed"), CHANGED)}
      onDone={() => onDone(t(how === "paid" ? "orders.cancel.done.paid" : "orders.cancel.done", { name }))}
      onOvertaken={onOvertaken}
    />
  );
}

const filterOptions = (t: Translate): Option<OrderFilter | typeof EVERY>[] => [
  { id: EVERY, label: t("orders.filter.all") },
  ...ORDER_FILTERS.map((id) => ({ id, label: t(`orders.filter.${id}`) })),
];

const columns = (t: Translate, locale: Locale): Column<Order>[] => [
  {
    id: "member",
    header: t("payments.member"),
    width: 11,
    cell: ({ member }) => (
      <span className="flex items-center gap-3 compact:gap-2">
        <Avatar name={nameOf(member)} />
        <span className="text-strong">{nameOf(member)}</span>
      </span>
    ),
  },
  { id: "what", header: t("orders.what"), width: 12, cell: (order) => linesOf(t, order) },
  { id: "total", header: t("orders.total"), width: 5, cell: ({ totalCents }) => <span className="tabular-nums">{euros(totalCents, locale)}</span> },
  { id: "state", header: t("payments.state"), width: 12, cell: (order) => <StatusChip {...orderState(t, order)} /> },
];
