import { t as text } from "@mikraal/common/i18n";
import { describe, expect, it } from "vitest";
import type { Translate } from "@/lib/health/describe";
import { lineText, orderedText, orderStateText, worthShowing } from "@/lib/orders/describe";
import { added, canAdd, choicesOf, choosable, counted, draftOf, sized, sizesLeft, stillOffered, totalOf, withoutSize } from "@/lib/orders/draft";
import type { Order, OrderForm, OrderItem } from "@/lib/orders/types";

const t: Translate = (key, values) => text(key, "es-ES", values);
const es = "es-ES";
const plain = (s: string) => s.replaceAll("\u00a0", " ");
const fleece: OrderItem = { id: "fleece", name: "Polar", priceCents: 2500, sizes: ["S", "M"] };
const scarf: OrderItem = { id: "scarf", name: "Pañoleta", priceCents: 600, sizes: [] };
const order = (more: Partial<Order> = {}): Order => ({
  id: "o", version: 1, paymentId: "p", paymentStatus: "pending", canChange: true, delivered: false, placedAt: "2026-11-04T18:00:00Z", totalCents: 3700,
  lines: [{ itemId: "fleece", name: "Polar", size: "M", quantity: 1, priceCents: 2500 }, { itemId: "scarf", name: "Pañoleta", quantity: 2, priceCents: 600 }], ...more,
});
const nora = { id: "nora", name: "Nora", isMe: false };
const form = (more: Partial<OrderForm> = {}): OrderForm => ({ id: "f", title: "Uniforme", open: true, orderBy: "2026-11-20", payBy: "2026-11-30", items: [fleece, scarf], members: [{ member: nora }], ...more });

describe("what can be ordered", () => {
  it("is shown while it is open and, later, only until it is handed over", () => {
    const shown = (more: Partial<OrderForm>, person?: string) => worthShowing([form(more)], person).length === 1;
    expect(shown({})).toBe(true);
    expect(shown({}, "mario")).toBe(false);
    expect(shown({ open: false })).toBe(false);
    expect(shown({ open: false, members: [{ member: nora, order: order() }] })).toBe(true);
    expect(shown({ open: false, members: [{ member: nora, order: order({ delivered: true }) }] })).toBe(false);
  });
  it("says how each order goes", () => {
    const state = (more: Partial<Order>, today = "2026-11-05") => plain(orderStateText(t, es, order(more), "2026-11-30", today));
    expect(state({})).toBe("Por pagar hasta el 30 de noviembre");
    expect(state({}, "2026-12-01")).toBe("Se pagaba hasta el 30 de noviembre");
    expect(state({ paymentStatus: "in-review" })).toBe("Pago en revisión");
    expect(state({ paymentStatus: "rejected" })).toBe("Hace falta otro justificante");
    expect(state({ paymentStatus: "paid" })).toBe("Pagado, por entregar");
    expect(state({ paymentStatus: "cancelled" })).toBe("Por entregar. No tienes que pagarlo.");
    expect(state({ paymentStatus: "paid", delivered: true })).toBe("Pagado y entregado");
    expect(state({ delivered: true })).toBe("Entregado, falta pagarlo");
  });
  it("tells what was ordered", () => {
    expect(lineText(t, order().lines[0]!)).toBe("1 × Polar, talla M");
    expect(plain(orderedText(t, es, order()))).toBe("1 × Polar, talla M y 2 × Pañoleta: 37 €.");
  });
});

describe("choosing", () => {
  const items = [fleece, scarf];
  it("adds, takes away and asks for the size", () => {
    let draft = added([], "fleece");
    expect(withoutSize(draft, items)?.itemId).toBe("fleece");
    draft = sized(draft, 0, "M");
    expect(withoutSize(draft, items)).toBeUndefined();
    draft = counted(added(draft, "scarf"), 1, 2);
    expect(totalOf(draft, items)).toBe(3700);
    expect(choicesOf(draft)).toEqual([{ itemId: "fleece", quantity: 1, size: "M" }, { itemId: "scarf", quantity: 2 }]);
    expect(counted(draft, 0, 0)).toEqual([{ itemId: "scarf", quantity: 2 }]);
  });
  it("another size is another line, and never the same twice", () => {
    const draft = added(sized(added([], "fleece"), 0, "M"), "fleece");
    expect([sizesLeft(draft, fleece, 0), sizesLeft(draft, fleece, 1), sizesLeft(draft, fleece)]).toEqual([["S", "M"], ["S"], ["S"]]);
  });
  it("stops at what the server takes", () => {
    expect([canAdd([], items, scarf, 19), canAdd([], items, scarf, 20)]).toEqual([true, false]);
    const dear = { ...scarf, priceCents: 600_000 };
    expect(canAdd([{ itemId: "scarf", quantity: 1 }], [dear], dear, 1)).toBe(false);
  });
  it("what was already ordered keeps its price and its size, even if it is no longer offered", () => {
    const now = choosable([{ ...fleece, priceCents: 3000, sizes: ["S"] }], order());
    expect(now).toEqual([{ ...fleece, sizes: ["S", "M"] }, { ...scarf }]);
    expect(totalOf(draftOf(order()), now)).toBe(3700);
  });
  it("when the group changes it, what is gone is not sent and its size is asked again", () => {
    const draft = [{ itemId: "fleece", size: "M", quantity: 1 }, { itemId: "scarf", quantity: 2 }];
    expect(stillOffered(draft, [{ ...fleece, sizes: ["S"] }])).toEqual([{ itemId: "fleece", quantity: 1 }]);
  });
});
