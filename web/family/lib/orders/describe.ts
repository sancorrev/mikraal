import type { Locale, MessageKey } from "@mikraal/common/i18n";
import { price } from "../activities/describe";
import { dayOnly } from "../payments/describe";
import { joinNames } from "../people";
import type { Order, OrderForm, OrderLine, OrderMember } from "./types";

type T = (key: MessageKey, values?: Record<string, string | number>) => string;

/** What can be ordered now and, afterwards, what somebody still waits to be given. */
export const worthShowing = (forms: readonly OrderForm[], person?: string) =>
  forms.filter(({ open, members }) => members.some((m) => (!person || m.member.id === person) && (open || (m.order && !m.order.delivered))));

/** Still to be paid by the family. */
export const owes = ({ paymentStatus }: Pick<Order, "paymentStatus">) => paymentStatus === "pending" || paymentStatus === "rejected";
/** Waits for a transfer: one whose proof was not good is not paid again without reading why. */
export const waitsForTransfer = (m: OrderMember): m is Required<OrderMember> => m.order?.paymentStatus === "pending";

/** How it goes, in one line: what is wrong or to be done first. */
export function orderStateText(t: T, locale: Locale, { paymentStatus, delivered }: Pick<Order, "paymentStatus" | "delivered">, payBy: string, today: string) {
  if (paymentStatus === "rejected") return t("payments.anotherProof");
  if (delivered) return t(paymentStatus === "paid" ? "orders.delivered" : paymentStatus === "cancelled" ? "orders.deliveredFree" : "orders.deliveredNotPaid");
  if (paymentStatus === "in-review") return t("orders.inReview");
  if (paymentStatus === "paid") return t("orders.paid");
  if (paymentStatus === "cancelled") return t("orders.notAsked");
  return t(payBy < today ? "orders.payWasUntil" : "orders.payUntil", { date: dayOnly(locale, payBy) });
}

/** «1 × Polar del grupo, talla M». */
export const lineText = (t: T, { quantity, name, size }: OrderLine) => t(size ? "orders.lineSize" : "orders.line", { quantity, name, size: size ?? "" });

/** «1 × Polar del grupo, talla M y 2 × Pañoleta: 37 €.» */
export const orderedText = (t: T, locale: Locale, { lines, totalCents }: Order) =>
  t("order.doneWhat", { lines: joinNames(locale, lines.map((l) => lineText(t, l))), amount: price(locale, totalCents) });
