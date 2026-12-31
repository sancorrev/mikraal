import type { Status } from "@/components/StatusChip";
import type { Translate } from "../i18n";
import type { Order, OrderedUnits, OrderForm } from "./types";

export const toDeliver = ({ orders, delivered }: Pick<OrderForm, "orders" | "delivered">) => orders - delivered;

/** While it can be ordered nothing is handed over; afterwards, that is what is left to do. */
export function formState(t: Translate, form: Pick<OrderForm, "open" | "orders" | "delivered">): Status {
  if (form.open) return { kind: "neutral", label: t("orders.state.open") };
  const left = toDeliver(form);
  if (left > 0) return { kind: "action", label: t("orders.order.to-deliver"), detail: String(left) };
  return form.orders > 0 ? { kind: "done", label: t("orders.order.delivered") } : { kind: "note", label: t("orders.state.closed") };
}

type Placed = Pick<Order, "status" | "paymentStatus" | "overdue">;
/** Nobody asks for anything any more: it was paid, or the group decided not to ask for it. */
const isSettled = ({ paymentStatus }: Placed) => paymentStatus === "paid" || paymentStatus === "cancelled";

/** One state for each order: what comes next, paying it or handing it over. */
export function orderState(t: Translate, order: Placed): Status {
  if (order.status === "cancelled") return { kind: "note", label: t("orders.order.cancelled") };
  if (order.status === "delivered") {
    return isSettled(order) ? { kind: "done", label: t("orders.order.delivered") } : { kind: "action", label: t("orders.order.delivered"), detail: t("orders.order.unpaid") };
  }
  if (isSettled(order)) return { kind: "action", label: t("orders.order.to-deliver") };
  if (order.paymentStatus === "in-review") return { kind: "neutral", label: t("orders.order.in-review") };
  return order.overdue ? { kind: "action", label: t("payments.state.overdue") } : { kind: "neutral", label: t("orders.order.to-pay") };
}

export const ORDER_FILTERS = ["to-deliver", "unpaid", "delivered", "cancelled"] as const;
export type OrderFilter = (typeof ORDER_FILTERS)[number];
const MATCHES: Readonly<Record<OrderFilter, (order: Placed) => boolean>> = {
  "to-deliver": (order) => order.status === "placed" && isSettled(order),
  unpaid: (order) => order.status !== "cancelled" && !isSettled(order),
  delivered: ({ status }) => status === "delivered",
  cancelled: ({ status }) => status === "cancelled",
};
export const isIn = (filter: OrderFilter, order: Placed) => MATCHES[filter](order);

/** «1 polar M, 2 pañoletas»: as it was called when it was ordered. */
export const linesOf = (t: Translate, { lines }: Pick<Order, "lines">) =>
  lines.map(({ quantity, name, size }) => t(size ? "orders.line.size" : "orders.line", { quantity, name, size: size ?? "" })).join(", ");

export interface UnitsOfItem {
  itemId: string;
  name: string;
  quantity: number;
  sizes: { size: string; quantity: number }[];
}
/** What has to be ordered from the shop: each thing, and how many of each size. */
export function unitsByItem(units: readonly OrderedUnits[]): UnitsOfItem[] {
  const items = new Map<string, UnitsOfItem>();
  for (const { itemId, name, size, quantity } of units) {
    const item = items.get(itemId) ?? { itemId, name, quantity: 0, sizes: [] };
    item.quantity += quantity;
    if (size) item.sizes.push({ size, quantity });
    items.set(itemId, item);
  }
  return [...items.values()];
}
