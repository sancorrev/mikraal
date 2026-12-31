import { describe, expect, it } from "vitest";
import type { Schemas } from "@/lib/api/client";
import { answeredAt, parseDay } from "@/lib/fake/clock";
import { feeId, paymentId } from "@/lib/fake/payments";
import { catalogue, type Translate } from "@/lib/i18n";
import { centsOf, centsUpTo, signedEuros } from "@/lib/money";
import { boardState, markChoices, paymentTitle, peopleOf, rowState } from "@/lib/payments/control";
import { dateGap, movementGap, movementOf } from "@/lib/payments/ledger-draft";
import type { BoardPayment, BoardRow } from "@/lib/payments/types";
import { uuidv7 } from "@/lib/uuid";
import { ask as asking, newWorld as startWorld, refusal } from "./contract";

const t: Translate = (key, values) => catalogue.text(key, "es-ES", values);
const DAY = "2026-11-03";
const on = <T>(work: () => T): T => answeredAt(parseDay(DAY), work);
const ask = <T = unknown>(...args: Parameters<typeof asking>): T => on(() => asking<T>(...args));
const newWorld = () => on(startWorld);
const plain = (text: string) => text.replace(/\s/g, " ");

type Board = Schemas["PaymentBoard"];
type Detail = Schemas["KraalPaymentDetail"];
type Ledger = Schemas["Ledger"];
const BOARD = "/v1/kraal/payment-board";
const BY_HAND = "/v1/kraal/payments/by-hand";

const payment = (part: Partial<BoardPayment> = {}): BoardPayment => ({ id: uuidv7(), title: "Cuota", position: 1, amountCents: 6000, status: "pending", overdue: false, ...part });
const row = (name: string, ...payments: BoardPayment[]): BoardRow => ({ member: { id: uuidv7(), name, surnames: "Pardo" }, inGroup: true, askedCents: 0, paidCents: 0, leftCents: 0, payments });

describe("how it is said", () => {
  it("how it was paid, only if it is not in the bank", () => {
    expect(boardState(t, payment({ status: "paid", byHand: "cash" }))).toEqual({ kind: "done", label: "Pagado", detail: "en mano" });
    expect(boardState(t, payment({ status: "paid", byHand: "transfer" })).detail).toBeUndefined();
  });
  it("of somebody, first what asks for something", () => {
    const state = (...all: Partial<BoardPayment>[]) => rowState(t, { payments: all.map(payment) }).label;
    expect(state({ status: "paid" }, { status: "in-review" }, { overdue: true })).toBe("Fuera de plazo");
    expect(state({ status: "paid" }, {}, { status: "in-review" })).toBe("Por revisar");
    expect(state({ status: "paid" }, {})).toBe("Pendiente");
    expect(state({ status: "paid" })).toBe("Pagado");
  });
  it("the part, only where there are several", () => {
    const [one, two, other] = [payment(), payment({ position: 2 }), payment({ title: "Fular" })];
    expect([one, two, other].map((each) => paymentTitle(t, each, [one, two, other]))).toEqual(["Cuota, plazo 1", "Cuota, plazo 2", "Fular"]);
  });
  it("a few people by their name, and the rest counted", () => {
    const rows = ["Ana", "Leo", "Vera", "Hugo"].map((name) => row(name));
    expect(peopleOf(t, rows.slice(0, 2), "es-ES")).toBe("Ana Pardo y Leo Pardo");
    expect(peopleOf(t, rows, "es-ES")).toBe("Ana Pardo, Leo Pardo y 2 más");
  });
  it("what came in and what went out, with its sign", () => {
    expect([30000, -42050, 0].map((cents) => plain(signedEuros(cents)))).toEqual(["+ 300 €", "− 420,50 €", "0 €"]);
  });
});

describe("what can be marked", () => {
  const parts = [1, 2].map((position) => ({ position, dueDate: DAY }));
  const [first, second, waiting] = [payment(), payment({ position: 2 }), payment({ status: "in-review" })];
  it("each part that somebody has left, and all of it; never what waits with a proof", () => {
    const choices = markChoices(t, [row("Ana", first, second), row("Leo", waiting, payment({ position: 2 }))], parts, "es-ES");
    expect(choices.map(({ label }) => plain(label))).toEqual(["Plazo 1, 60 €", "Plazo 2, 2 pagos, 120 €", "Todo lo que queda, 180 €"]);
    expect(choices.flatMap(({ paymentIds }) => paymentIds)).not.toContain(waiting.id);
  });
  it("with one thing there is nothing to choose, and with nothing left there is none", () => {
    expect(markChoices(t, [row("Ana", first)], parts, "es-ES")).toHaveLength(1);
    expect(markChoices(t, [row("Ana", first, second)], [], "es-ES").map(({ id }) => id)).toEqual(["all"]);
    expect(markChoices(t, [row("Leo", waiting)], parts, "es-ES")).toEqual([]);
  });
});

describe("what is written down", () => {
  const draft = { kind: "expense" as const, concept: " Autobús ", amount: "700", date: DAY, sourceId: "" };
  it("today or up to a year ago", () => {
    expect([DAY, "2025-11-03", "2025-11-02", "2026-11-04", ""].map((day) => dateGap(day, DAY))).toEqual([undefined, undefined, "old", "future", "no-date"]);
    expect(dateGap("2027-02-28", "2028-02-29")).toBeUndefined();
  });
  it("the first thing that is missing, and what is sent", () => {
    expect(movementGap({ ...draft, concept: " " }, DAY)).toEqual({ field: "concept" });
    expect(movementGap({ ...draft, amount: "0" }, DAY)).toEqual({ field: "amount" });
    expect(movementGap(draft, DAY)).toBeUndefined();
    expect(movementOf("x", draft)).toEqual({ id: "x", kind: "expense", concept: "Autobús", amountCents: 70000, date: DAY });
  });
  it("more than what a family can be asked for, up to what the contract takes", () => {
    expect(["10000", "10001"].map((one) => centsOf(one))).toEqual([1_000_000, undefined]);
    expect(["100000", "100000,01"].map((one) => centsUpTo(10_000_000, one))).toEqual([10_000_000, undefined]);
  });
});

describe("the invented server", () => {
  const board = (query: Record<string, string> = {}, world = newWorld()) => ask<Board>("GET", BOARD, { world, query });
  const mark = (paymentIds: string[], id = uuidv7()) => ({ id, paymentIds, method: "cash", receivedOn: DAY });

  it("gives everybody's totals whatever is looked for", () => {
    const { rows, people, paidCents } = board({ sourceId: feeId(1), search: "benet" });
    expect([rows.length, people, paidCents]).toEqual([1, 11, 48000]);
    expect(board({ sourceId: feeId(1), state: "paid" }).rows.map(({ member }) => member.name)).toEqual(["Sara", "Vera", "Julia"]);
  });
  it("marks all or none, once, and undoes what shares the receipt", () => {
    const world = newWorld();
    const own = board({ sourceId: feeId(1) }, world).rows.find(({ member }) => member.name === "Irene")!.payments.map(({ id }) => id);
    expect(refusal(() => ask("POST", BY_HAND, { world, body: mark([own[0]!, paymentId(1)]) }))).toBe("payments-not-open");
    const body = mark(own.slice(0, 2));
    ask("POST", BY_HAND, { world, body });
    ask("POST", BY_HAND, { world, body });
    const paid = ask<Detail>("GET", `/v1/kraal/payments/${own[0]}`, { world });
    expect(paid.receipt?.number).toBe("2026/0064");
    expect(paid.handRecords).toHaveLength(1);
    ask("POST", `/v1/kraal/payments/${own[1]}/undo`, { world, body: { reason: "No era" } });
    const after = ask<Detail>("GET", `/v1/kraal/payments/${own[0]}`, { world });
    expect([after.payment.status, after.receipt, after.handRecords?.[0]?.undoneReason]).toEqual(["pending", undefined, "No era"]);
    expect(refusal(() => ask("POST", `/v1/kraal/payments/${paymentId(12)}/undo`, { world, body: { reason: "x" } }))).toBe("payment-not-by-hand");
  });
  it("the book adds up, and a voided movement stays without counting", () => {
    const world = newWorld();
    const book = () => ask<Ledger>("GET", "/v1/kraal/ledger", { world });
    const { familiesCents, otherIncomeCents, expenseCents, refundedCents, resultCents, movements } = book();
    expect(resultCents).toBe(familiesCents + otherIncomeCents - expenseCents - refundedCents);
    ask("POST", `/v1/kraal/ledger/movements/${movements[0]!.id}/void`, { world, body: { reason: "Repetido" } });
    expect(book().resultCents).toBe(resultCents + movements[0]!.amountCents);
    expect(book().movements).toHaveLength(movements.length);
  });
  it("is only for whoever handles the money", () => {
    for (const path of [BOARD, "/v1/kraal/ledger"]) expect(refusal(() => ask("GET", path, { persona: "secretary", world: newWorld() }))).toBe("forbidden");
  });
});
