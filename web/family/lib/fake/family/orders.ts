import type { NewOrder, Order, OrderChange, OrderChoice, OrderForm, OrderLine } from "../../orders/types";
import { Problem } from "../server";
import { ask, payers } from "./payments";
import { personWith, worldOf } from "./state";
import type { FakeOrderForm, World } from "./worlds";

const isOpen = (w: World, f: FakeOrderForm) => !f.closed && f.orderBy >= w.today;
const totalOf = (lines: readonly OrderLine[]) => lines.reduce((sum, l) => sum + l.quantity * l.priceCents, 0);
const paymentOf = (w: World, paymentId: string) => w.payments.find((p) => p.id === paymentId)!;

function viewOf(w: World, form: FakeOrderForm): OrderForm {
  const { orders, sections, closed: _, ...said } = form;
  const open = isOpen(w, form);
  const orderOf = (memberId: string): Order | undefined => {
    const own = orders.find((o) => o.memberId === memberId);
    if (!own) return undefined;
    const { memberId: __, ...order } = own;
    const { status } = paymentOf(w, own.paymentId);
    return { ...order, totalCents: totalOf(own.lines), paymentStatus: status, canChange: open && status === "pending" && !own.delivered };
  };
  return {
    ...said, open,
    members: payers(w)
      .map((c) => ({ member: { id: c.id, name: c.name, isMe: w.holder?.id === c.id }, order: orderOf(c.id), isFor: !sections || sections.some((s) => s.id === c.section.id) }))
      .filter(({ order, isFor }) => order || (open && isFor))
      .map(({ member, order }) => ({ member, ...(order ? { order } : {}) })),
  };
}

function found(w: World, id: string) {
  const form = w.orderForms.find((f) => f.id === id);
  if (!form || viewOf(w, form).members.length === 0) throw new Problem(404, "not-found");
  return form;
}
function ordered(sessionId: string | undefined, id: string) {
  const w = worldOf(sessionId);
  const form = w.orderForms.find((f) => f.orders.some((o) => o.id === id));
  const order = form?.orders.find((o) => o.id === id);
  if (!form || !order) throw new Problem(404, "not-found");
  personWith(w, order.memberId, "pay");
  return { w, form, order };
}

/** listMyOrderForms */
export function forms(sessionId: string | undefined): { forms: OrderForm[] } {
  const w = worldOf(sessionId);
  if (!w.activeGroupId) throw new Problem(409, "no-active-group");
  return { forms: w.orderForms.map((f) => viewOf(w, f)).filter((f) => f.members.length > 0) };
}
/** viewMyOrderForm */
export function form(sessionId: string | undefined, id: string) {
  const w = worldOf(sessionId);
  return viewOf(w, found(w, id));
}

/** What is chosen, with its price: what it already had keeps its own. */
function linesOf(choices: OrderChoice[], { items }: FakeOrderForm, had: readonly OrderLine[], seen: number): OrderLine[] {
  const lines = choices.map(({ itemId, size, quantity }): OrderLine => {
    const item = items.find((i) => i.id === itemId);
    const kept = had.find((l) => l.itemId === itemId && l.size === size);
    if (!kept && (!item || (item.sizes.length > 0 ? !size || !item.sizes.includes(size) : size))) throw new Problem(409, "order-form-changed");
    return { itemId, name: item?.name ?? kept!.name, quantity, priceCents: had.find((l) => l.itemId === itemId)?.priceCents ?? item!.priceCents, ...(size ? { size } : {}) };
  });
  if (totalOf(lines) !== seen) throw new Problem(409, "order-form-changed");
  return lines;
}

/** placeOrder. The same one sent again is the same one. */
export function place(sessionId: string | undefined, formId: string, body: Record<string, unknown>) {
  const w = worldOf(sessionId);
  const { id, memberId, lines, totalCents } = body as unknown as NewOrder;
  personWith(w, memberId, "pay");
  const form = found(w, formId);
  if (form.orders.some((o) => o.id === id)) return viewOf(w, form);
  if (!isOpen(w, form)) throw new Problem(409, "order-form-closed");
  if (!w.groupAccount) throw new Problem(409, "group-account-missing");
  if (form.orders.some((o) => o.memberId === memberId)) throw new Problem(409, "order-exists");
  const chosen = linesOf(lines, form, [], totalCents);
  const payment = ask(w, { memberId, kind: "order", title: form.title, orderFormId: form.id, amountCents: totalCents, dueDate: form.payBy }, "PED26-T4M");
  form.orders.push({ id, memberId, version: 1, lines: chosen, paymentId: payment.id, delivered: false, placedAt: `${w.today}T18:30:00Z` });
  return viewOf(w, form);
}

function checkOpen(w: World, form: FakeOrderForm, paymentId: string) {
  if (paymentOf(w, paymentId).status !== "pending") throw new Problem(409, "order-not-editable");
  if (!isOpen(w, form)) throw new Problem(409, "order-form-closed");
}
/** changeOrder */
export function change(sessionId: string | undefined, id: string, body: Record<string, unknown>) {
  const { w, form, order } = ordered(sessionId, id);
  const { version, lines, totalCents } = body as unknown as OrderChange;
  checkOpen(w, form, order.paymentId);
  if (version !== order.version) throw new Problem(409, "order-changed");
  Object.assign(order, { lines: linesOf(lines, form, order.lines, totalCents), version: version + 1 });
  Object.assign(paymentOf(w, order.paymentId), { amountCents: totalCents, baseCents: totalCents });
  return viewOf(w, form);
}
/** cancelOrder */
export function cancel(sessionId: string | undefined, id: string) {
  const { w, form, order } = ordered(sessionId, id);
  checkOpen(w, form, order.paymentId);
  form.orders = form.orders.filter((o) => o !== order);
  w.payments = w.payments.filter((p) => p.id !== order.paymentId);
  return viewOf(w, form);
}

/** What the group does meanwhile, or the other person of the family. */
export function orderMeanwhile(sessionId: string | undefined, said: { id?: unknown; close?: unknown; price?: unknown; orderFor?: unknown }) {
  const w = worldOf(sessionId);
  const form = found(w, String(said.id));
  const [first] = form.items;
  if (said.close) form.closed = true;
  if (typeof said.price === "number") form.items = form.items.map((i) => (i === first ? { ...i, priceCents: said.price as number } : i));
  if (typeof said.orderFor === "string") {
    const scarf = form.items.at(-1)!;
    place(sessionId, form.id, { id: crypto.randomUUID(), memberId: said.orderFor, lines: [{ itemId: scarf.id, quantity: 1 }], totalCents: scarf.priceCents });
  }
}
