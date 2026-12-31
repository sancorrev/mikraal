import { addDays } from "../activities/days";
import type { Schemas } from "../api/client";
import { today } from "./clock";
import { FakeProblem, now, ok, type FakeRequest, type Operation, type Operations } from "./operation";
import { FAKE_GROUP, FAKE_SECTIONS } from "./people";
import { everyPayment, moneyOf, move, notPast, personOf, sample, withAccount, type FakeTreasury } from "./payments";

type Form = Schemas["KraalOrderForm"];
type Item = Schemas["KraalOrderItem"];
type Order = Schemas["KraalOrder"];

/** What it does not say is worked out from its orders. */
export type FakeOrderForm = Pick<Form, "id" | "version" | "title" | "description" | "sections" | "orderBy" | "payBy" | "items" | "status" | "createdAt">;
/** Its payment is another one of the treasury. */
export type FakeOrder = Pick<Order, "id" | "lines" | "status" | "paymentId" | "placedAt" | "deliveredAt"> & { formId: string };

const id = (kind: string, n: number) => `0193f1a0-0000-7000-8000-0000${kind}${String(n).padStart(6, "0")}`;
export const orderFormId = (n: number) => id("e6", n);
export const orderId = (n: number) => id("e7", n);
const item = (n: number, name: string, priceCents: number, sizes = ""): Item => ({ id: id("e8", n), name, priceCents, sizes: sizes ? sizes.split(" ") : [] });

const [FLEECE, SHIRT, SCARF] = [item(1, "Polar del grupo", 2500, "8-10 10-12 S M L XL"), item(2, "Camisa de uniforme", 2200, "8-10 10-12 S M L"), item(3, "Pañoleta", 600)] as const;
const [TEE, NEW_SCARF] = [item(4, "Camiseta", 1200, "S M L"), item(5, "Pañoleta nueva", 600)] as const;

type Placed = [who: string, what: [Item, number, string?][], how: "pending" | "paid" | "delivered" | "cancelled"];

/** One that can still be ordered from, another to hand over and one that is done. */
export function withOrders(treasury: FakeTreasury): FakeTreasury {
  const day = (n: number) => addDays(today(), n);
  const forms: { form: FakeOrderForm; due: number; orders: Placed[] }[] = [
    {
      form: { id: orderFormId(1), version: 1, title: "Uniforme y polar", description: "El polar tarda un mes en llegar.", sections: [], orderBy: day(14), payBy: day(28), items: [FLEECE, SHIRT, SCARF], status: "active", createdAt: `${day(-6)}T18:00:00Z` },
      due: 28,
      orders: [
        ["Lola Vidal", [[FLEECE, 1, "M"], [SCARF, 2]], "paid"],
        ["Mario Molina", [[FLEECE, 1, "10-12"], [SHIRT, 1, "10-12"]], "paid"],
        ["Aitor Ruiz", [[FLEECE, 1, "L"], [SHIRT, 1, "L"]], "pending"],
        ["Vera Costa", [[SCARF, 1]], "delivered"],
        ["Marc Oliva", [[SHIRT, 1, "10-12"]], "pending"],
        ["Alba Ferrer", [[FLEECE, 1, "S"]], "cancelled"],
      ],
    },
    {
      form: { id: orderFormId(2), version: 2, title: "Camiseta del aniversario", sections: [], orderBy: day(-12), payBy: day(-4), items: [TEE], status: "closed", createdAt: `${day(-40)}T18:00:00Z` },
      due: -4,
      orders: [
        ["Nora Molina", [[TEE, 2, "S"]], "paid"],
        ["Leo Navarro", [[TEE, 1, "M"]], "delivered"],
        ["Irene Pardo", [[TEE, 1, "L"]], "pending"],
      ],
    },
    {
      form: { id: orderFormId(3), version: 1, title: "Pañoletas nuevas", sections: [FAKE_SECTIONS.cubs], orderBy: day(-33), payBy: day(-26), items: [NEW_SCARF], status: "closed", createdAt: `${day(-50)}T18:00:00Z` },
      due: -26,
      orders: [
        ["Vera Costa", [[NEW_SCARF, 1]], "delivered"],
        ["Unai Soto", [[NEW_SCARF, 2]], "delivered"],
      ],
    },
  ];
  let n = 0;
  for (const { form, due, orders } of forms) {
    treasury.orderForms.push(form);
    for (const [who, what, how] of orders) {
      n += 1;
      const lines = what.map(([{ id: itemId, name, priceCents }, quantity, size]) => ({ itemId, name, quantity, priceCents, ...(size ? { size } : {}) }));
      const isPaid = how === "paid" || how === "delivered";
      const detail = sample(2000 + n, {
        who, title: form.title, kind: "order", source: { id: form.id, kind: "order", title: form.title }, cents: totalOf(lines), due,
        status: isPaid ? "paid" : how, reference: `PED26-K${n}T-5WH`, ...(isPaid ? { sent: -5, receipt: 20 + n } : {}),
      });
      treasury.later.push({ ...detail, orderFormId: form.id });
      treasury.orders.push({
        id: orderId(n), formId: form.id, lines, status: how === "delivered" || how === "cancelled" ? how : "placed", paymentId: detail.payment.id, placedAt: `${day(-6)}T19:00:00Z`,
        ...(how === "delivered" ? { deliveredAt: `${day(-1)}T17:00:00Z` } : {}),
      });
    }
  }
  return treasury;
}

const totalOf = (lines: Order["lines"]) => lines.reduce((sum, { quantity, priceCents }) => sum + quantity * priceCents, 0);
const paymentOf = (money: FakeTreasury, { paymentId }: FakeOrder) => everyPayment(money).find(({ payment }) => payment.id === paymentId)!;

function orderOf(money: FakeTreasury, order: FakeOrder): Order {
  const { formId: _, ...known } = order;
  const { payment } = paymentOf(money, order);
  return { ...known, member: payment.member, totalCents: totalOf(order.lines), paymentStatus: payment.status, overdue: payment.overdue };
}
const ordersOf = (money: FakeTreasury, formId: string) =>
  money.orders
    .filter((one) => one.formId === formId)
    .map((one) => orderOf(money, one))
    .sort((a, b) => Number(a.status === "cancelled") - Number(b.status === "cancelled") || a.member.surnames.localeCompare(b.member.surnames));

function viewOf(money: FakeTreasury, form: FakeOrderForm): Form {
  const own = ordersOf(money, form.id).filter(({ status }) => status !== "cancelled");
  const sum = (some: Order[]) => some.reduce((all, { totalCents }) => all + totalCents, 0);
  return {
    ...form,
    allSections: form.sections.length === 0,
    roundName: FAKE_GROUP.round.name,
    open: form.status === "active" && form.orderBy >= today(),
    orders: own.length,
    delivered: own.filter(({ status }) => status === "delivered").length,
    askedCents: sum(own.filter(({ paymentStatus }) => paymentStatus !== "cancelled")),
    paidCents: sum(own.filter(({ paymentStatus }) => paymentStatus === "paid")),
  };
}

function detailOf(money: FakeTreasury, form: FakeOrderForm) {
  const units = new Map<string, Schemas["OrderedUnits"]>();
  for (const { lines, status, paymentStatus } of ordersOf(money, form.id)) {
    if (status === "cancelled") continue;
    for (const { itemId, name, size, quantity } of lines) {
      const one = units.get(`${itemId}/${size}`) ?? { itemId, name, ...(size ? { size } : {}), quantity: 0, paid: 0 };
      units.set(`${itemId}/${size}`, { ...one, quantity: one.quantity + quantity, paid: one.paid + (paymentStatus === "paid" ? quantity : 0) });
    }
  }
  const place = (one: { itemId: string; size?: string }) => {
    const at = form.items.findIndex((each) => each.id === one.itemId);
    return at * 100 + (form.items[at]?.sizes.indexOf(one.size ?? "") ?? 0);
  };
  return ok<Schemas["KraalOrderFormDetail"]>({ form: viewOf(money, form), units: [...units.values()].sort((a, b) => place(a) - place(b)) });
}

function formOf(request: FakeRequest) {
  const money = moneyOf(request);
  const form = money.orderForms.find((one) => one.id === request.id);
  if (!form) throw new FakeProblem(404, "not-found");
  return { money, form };
}

const list: Operation = (request) => {
  const money = moneyOf(request);
  return ok<Schemas["KraalOrderForms"]>({ forms: money.orderForms.map((form) => viewOf(money, form)).sort((a, b) => b.createdAt.localeCompare(a.createdAt)) });
};
const one: Operation = (request) => {
  const { money, form } = formOf(request);
  return detailOf(money, form);
};
const orders: Operation = (request) => {
  const { money, form } = formOf(request);
  return ok<Schemas["KraalOrders"]>({ orders: ordersOf(money, form.id) });
};

type Content = Omit<Schemas["NewOrderForm"], "id">;
function contentOf({ allSections, sectionIds, ...written }: Content, before?: FakeOrderForm) {
  const wrong = [
    ...(allSections === sectionIds.length > 0 ? ["sectionIds"] : []),
    ...(written.payBy < written.orderBy ? ["payBy"] : []),
    ...(new Set(written.items.map(({ name }) => name.toLowerCase())).size < written.items.length ? ["items"] : []),
  ];
  if (wrong.length > 0) throw new FakeProblem(400, "invalid-request", { fields: wrong });
  if (written.orderBy !== before?.orderBy) notPast(written.orderBy, "orderBy");
  if (written.payBy !== before?.payBy) notPast(written.payBy, "payBy");
  return { ...written, sections: Object.values(FAKE_SECTIONS).filter((section) => sectionIds.includes(section.id)) };
}

const create: Operation = (request) => {
  const money = withAccount(request);
  const { id: asId, ...written } = request.body as Schemas["NewOrderForm"];
  const known = money.orderForms.find((form) => form.id === asId);
  if (known) return detailOf(money, known);
  const made: FakeOrderForm = { ...contentOf(written), id: asId, version: 1, status: "active", createdAt: now() };
  money.orderForms.push(made);
  return detailOf(money, made);
};

/** In `overtaken`, a colleague has just given two more days. */
const change: Operation = (request) => {
  const { money, form } = formOf(request);
  const { version, ...written } = request.body as Schemas["OrderFormChange"];
  if (request.scenario === "overtaken" && form.version === 1) Object.assign(form, { version: 2, orderBy: addDays(form.orderBy, 2) });
  if (form.version !== version) throw new FakeProblem(409, "order-form-changed");
  if (form.status !== "active") throw new FakeProblem(409, "order-form-closed");
  Object.assign(form, { description: undefined }, contentOf(written, form), { version: version + 1 });
  return detailOf(money, form);
};

function cancelOne(money: FakeTreasury, order: FakeOrder) {
  if (order.status === "cancelled") return;
  if (order.status === "delivered") throw new FakeProblem(409, "order-not-editable", { orderStatus: order.status });
  order.status = "cancelled";
  const detail = paymentOf(money, order);
  if (detail.payment.status === "paid") detail.payment.refund = { reason: "order-cancelled", since: now() };
  else if (detail.payment.status !== "cancelled") move(detail, "cancelled");
}

const close: Operation = (request) => {
  const { money, form } = formOf(request);
  const { cancel } = request.body as Schemas["OrderFormClosing"];
  form.status = "closed";
  money.orders
    .filter((order) => order.formId === form.id && order.status === "placed")
    .filter((order) => cancel === "all" || (cancel === "unpaid" && paymentOf(money, order).payment.status !== "paid"))
    .forEach((order) => cancelOne(money, order));
  return detailOf(money, form);
};

/** All of them or none. In `overtaken`, the family has just cancelled the first one. */
const deliver: Operation = (request) => {
  const { money, form } = formOf(request);
  const { orderIds, delivered } = request.body as Schemas["OrderDelivery"];
  const chosen = money.orders.filter((order) => order.formId === form.id && orderIds.includes(order.id));
  if (request.scenario === "overtaken" && chosen[0]?.status === "placed") cancelOne(money, chosen[0]);
  if (chosen.some(({ status }) => status === "cancelled")) throw new FakeProblem(409, "order-not-editable", { orderStatus: "cancelled" });
  for (const order of chosen) {
    order.status = delivered ? "delivered" : "placed";
    order.deliveredAt = delivered ? now() : undefined;
  }
  return ok<Schemas["KraalOrders"]>({ orders: ordersOf(money, form.id) });
};

const cancel: Operation = (request) => {
  const money = moneyOf(request);
  const order = money.orders.find((each) => each.id === request.id);
  if (!order) throw new FakeProblem(404, "not-found");
  if (request.scenario === "overtaken" && order.status === "placed") order.status = "delivered";
  cancelOne(money, order);
  return ok<Schemas["KraalOrders"]>({ orders: ordersOf(money, order.formId) });
};

export const orderOperations: Operations = {
  "GET /v1/kraal/order-forms": list,
  "POST /v1/kraal/order-forms": create,
  "GET /v1/kraal/order-forms/{id}": one,
  "PUT /v1/kraal/order-forms/{id}": change,
  "POST /v1/kraal/order-forms/{id}/close": close,
  "GET /v1/kraal/order-forms/{id}/orders": orders,
  "POST /v1/kraal/order-forms/{id}/deliveries": deliver,
  "POST /v1/kraal/orders/{id}/cancel": cancel,
};
