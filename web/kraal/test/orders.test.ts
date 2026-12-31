import { describe, expect, it } from "vitest";
import type { Schemas } from "@/lib/api/client";
import { answeredAt, parseDay } from "@/lib/fake/clock";
import { orderFormId, orderId } from "@/lib/fake/orders";
import { FAKE_SECTIONS } from "@/lib/fake/people";
import { catalogue, type Translate } from "@/lib/i18n";
import { formState, isIn, linesOf, orderState, unitsByItem } from "@/lib/orders/describe";
import { changeOf, draftOf, emptyDraft, newOrderFormOf, orderFormGap, rebased, sizesOf, type OrderFormDraft } from "@/lib/orders/draft";
import type { Order } from "@/lib/orders/types";
import { uuidv7 } from "@/lib/uuid";
import { ask as asking, newWorld as startWorld, refusal } from "./contract";

const t: Translate = (key, values) => catalogue.text(key, "es-ES", values);
const DAY = "2026-11-03";
const on = <T>(work: () => T): T => answeredAt(parseDay(DAY), work);
const ask = <T = unknown>(...args: Parameters<typeof asking>): T => on(() => asking<T>(...args));
const newWorld = () => on(startWorld);
type World = ReturnType<typeof newWorld>;

type Detail = Schemas["KraalOrderFormDetail"];
const FORMS = "/v1/kraal/order-forms";
const form = (n: number, action = "") => `${FORMS}/${orderFormId(n)}${action}`;
const one = (n: number, world: World) => ask<Detail>("GET", form(n), { world });
const orders = (n: number, world: World) => ask<Schemas["KraalOrders"]>("GET", form(n, "/orders"), { world }).orders;

describe("how it is said", () => {
  const placed = { status: "placed", paymentStatus: "pending", overdue: false } as const;
  it("one state for each order: what comes next", () => {
    const said = (part: Partial<Pick<Order, "status" | "paymentStatus" | "overdue">>) => {
      const { kind, label, detail } = orderState(t, { ...placed, ...part });
      return [kind, label, detail].filter(Boolean).join(" ");
    };
    expect(said({})).toBe("neutral Por pagar");
    expect(said({ overdue: true })).toBe("action Fuera de plazo");
    expect(said({ paymentStatus: "in-review" })).toBe("neutral Pago en revisión");
    expect(said({ paymentStatus: "paid" })).toBe("action Por entregar");
    // The group decided not to ask for it.
    expect(said({ paymentStatus: "cancelled" })).toBe("action Por entregar");
    expect(said({ status: "delivered", paymentStatus: "paid" })).toBe("done Entregado");
    expect(said({ status: "delivered" })).toBe("action Entregado sin pagar");
    expect(said({ status: "cancelled", paymentStatus: "cancelled" })).toBe("note Cancelado");
  });
  it("each filter, and what was handed over without being paid is in both", () => {
    const given = { ...placed, status: "delivered" } as const;
    expect([isIn("unpaid", given), isIn("delivered", given), isIn("to-deliver", given)]).toEqual([true, true, false]);
    expect([isIn("unpaid", placed), isIn("to-deliver", placed)]).toEqual([true, false]);
    expect(isIn("unpaid", { ...placed, status: "cancelled" })).toBe(false);
  });
  it("a form: open, then what is left to hand over", () => {
    const said = (open: boolean, count: number, delivered: number) => formState(t, { open, orders: count, delivered });
    expect(said(true, 5, 1)).toEqual({ kind: "neutral", label: "Abierto" });
    expect(said(false, 5, 1)).toEqual({ kind: "action", label: "Por entregar", detail: "4" });
    expect([said(false, 5, 5).label, said(false, 0, 0).label]).toEqual(["Entregado", "Cerrado"]);
  });
  it("what somebody ordered, and how many of each size there are to buy", () => {
    const { units } = one(1, newWorld());
    expect(linesOf(t, orders(1, newWorld()).find(({ member }) => member.name === "Lola")!)).toBe("1 Polar del grupo M, 2 Pañoleta");
    expect(unitsByItem(units).map(({ name, quantity, sizes }) => [name, quantity, sizes.map(({ size, quantity: count }) => `${size} ${count}`).join()])).toEqual([
      ["Polar del grupo", 3, "10-12 1,M 1,L 1"], ["Camisa de uniforme", 3, "10-12 2,L 1"], ["Pañoleta", 3, ""],
    ]);
  });
});

describe("writing one", () => {
  const item = { id: uuidv7(), name: "Polar", price: "25", sizes: "S, M" };
  const draft = (part: Partial<OrderFormDraft> = {}): OrderFormDraft => ({ ...emptyDraft(), title: "Uniforme", orderBy: "2026-11-20", payBy: "2026-11-30", items: [item], ...part });
  it("the sizes, separated by commas", () => expect(sizesOf(" S, M,,L , M")).toEqual(["S", "M", "L"]));
  it("the first thing that is missing, and where", () => {
    const gap = (part: Partial<OrderFormDraft>, before?: OrderFormDraft) => {
      const missing = orderFormGap(draft(part), DAY, before);
      return missing && `${missing.field} ${missing.gap}`;
    };
    expect(gap({})).toBeUndefined();
    expect(gap({ title: " ", orderBy: "" })).toBe("title no-title");
    expect(gap({ orderBy: "" })).toBe("orderBy no-order-by");
    expect(gap({ orderBy: "2026-11-02" })).toBe("orderBy past-order-by");
    expect(gap({ payBy: "" })).toBe("payBy no-pay-by");
    expect(gap({ payBy: "2026-11-19" })).toBe("payBy pay-before-order");
    expect(gap({ isForAll: false })).toBe("sections no-sections");
    expect(gap({ items: [item, { ...item, id: uuidv7(), name: "polar " }] })).toBe("name-1 same-item");
    expect(gap({ items: [{ ...item, name: "" }] })).toBe("name-0 no-item");
    expect(gap({ items: [{ ...item, price: "0" }] })).toBe("price-0 no-price");
    expect(gap({ items: [{ ...item, sizes: "S M L XL y también XXL grande" }] })).toBe("sizes-0 long-size");
    expect(gap({ items: [{ ...item, sizes: Array.from({ length: 21 }, (_, n) => n).join() }] })).toBe("sizes-0 many-sizes");
    // Days that went by do not get in the way if they are the ones it had.
    const past = { orderBy: "2026-10-20", payBy: "2026-10-30" };
    expect(gap(past, draft(past))).toBeUndefined();
    expect(gap({ ...past, payBy: "2026-10-31" }, draft(past))).toBe("payBy past-pay-by");
  });
  it("what somebody else has changed is kept, and what was written here too", () => {
    const [before, theirs] = [draft(), draft({ orderBy: "2026-11-25", description: "Tarda un mes" })];
    expect(rebased({ ...before, title: "Mío" }, before, theirs)).toMatchObject({ title: "Mío", orderBy: "2026-11-25", description: "Tarda un mes" });
  });
});

describe("the invented server", () => {
  it("makes one once, and a day that went by is only for the one that had it", () => {
    const world = newWorld();
    const id = uuidv7();
    const draft = { ...emptyDraft(), title: "Sudadera", orderBy: "2026-11-20", payBy: "2026-11-30", isForAll: false, sectionIds: new Set([FAKE_SECTIONS.cubs.id]), items: [{ id: uuidv7(), name: "Sudadera", price: "18,50", sizes: "S" }] };
    const body = newOrderFormOf(id, draft);
    ask("POST", FORMS, { world, body });
    const { form: made } = ask<Detail>("POST", FORMS, { world, body });
    expect(made).toMatchObject({ title: "Sudadera", open: true, orders: 0, allSections: false, items: [{ priceCents: 1850, sizes: ["S"] }] });
    expect(ask<Schemas["KraalOrderForms"]>("GET", FORMS, { world }).forms).toHaveLength(4);
    expect(draftOf(made)).toEqual({ ...draft, description: "" });
    expect(refusal(() => ask("POST", FORMS, { world, body: { ...body, id: uuidv7(), orderBy: "2026-11-01" } }))).toBe("invalid-request");
    expect(refusal(() => ask("PUT", `${FORMS}/${id}`, { world, body: changeOf(9, draft) }))).toBe("order-form-changed");
  });
  it("cancelling what is paid leaves a refund, and what was handed over is not cancelled", () => {
    const world = newWorld();
    const [paid, given] = [orders(1, world).find(({ member }) => member.name === "Lola")!, orders(1, world).find(({ status }) => status === "delivered")!];
    ask("POST", `/v1/kraal/orders/${paid.id}/cancel`, { world });
    expect(ask<Schemas["KraalPaymentDetail"]>("GET", `/v1/kraal/payments/${paid.paymentId}`, { world }).payment.refund?.reason).toBe("order-cancelled");
    expect(one(1, world).form).toMatchObject({ orders: 4, paidCents: 5300 });
    expect(refusal(() => ask("POST", `/v1/kraal/orders/${given.id}/cancel`, { world }))).toBe("order-not-editable");
  });
  it("closing it cancels what is said, and nothing more", () => {
    const after = (cancel: Schemas["OrderFormClosing"]["cancel"]) => {
      const world = newWorld();
      ask("POST", form(1, "/close"), { world, body: { cancel } });
      return orders(1, world).filter(({ status }) => status === "cancelled").length;
    };
    expect([after("none"), after("unpaid"), after("all")]).toEqual([1, 3, 5]);
  });
  it("all of them are handed over, or none", () => {
    const world = newWorld();
    const body = { orderIds: [orderId(1), orderId(6)], delivered: true };
    expect(refusal(() => ask("POST", form(1, "/deliveries"), { world, body }))).toBe("order-not-editable");
    expect(one(1, world).form.delivered).toBe(1);
  });
  it("is only for whoever handles the money", () => {
    for (const path of [FORMS, form(1), form(1, "/orders")]) expect(refusal(() => ask("GET", path, { persona: "secretary", world: newWorld() }))).toBe("forbidden");
  });
  it("one transfer that pays three parts is answered once", () => {
    const world = newWorld();
    const inReview = () => ask<Schemas["KraalPayments"]>("GET", "/v1/kraal/payments", { world, query: { status: "in-review" } }).payments;
    const [nora] = inReview();
    expect(nora!.together).toMatchObject({ amountCents: 16200, payments: 3 });
    const detail = ask<Schemas["KraalPaymentDetail"]>("GET", `/v1/kraal/payments/${nora!.id}`, { world });
    ask("POST", `/v1/kraal/payments/${nora!.id}/verify`, { world, body: { proofId: detail.proofs[0]!.id } });
    const row = ask<Schemas["PaymentBoard"]>("GET", "/v1/kraal/payment-board", { world, query: { search: "Nora" } }).rows[0]!;
    expect(row.payments.filter(({ title }) => title === "Cuota de ronda").map(({ status }) => status)).toEqual(["paid", "paid", "paid"]);
  });
});
