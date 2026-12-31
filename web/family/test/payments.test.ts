import { t as text } from "@mikraal/common/i18n";
import { describe, expect, it, vi } from "vitest";
import type { Translate } from "@/lib/health/describe";
import { ApiError } from "@/lib/http";
import { activityPaymentState, amountOf, breakdown, byDueDate, fullDay, goesInTransfer, isEmpty, nextToPay, ofActivity, onePerTransfer, owedNow, paidDetail, plainAmount, readableIban, rejectedProof, reviewDetail, sentProof, shortMonth, toPayDetail, toPayState, waysToPay } from "@/lib/payments/describe";
import { sendProof, type ChosenProof } from "@/lib/payments/send";
import type { FamilyPayment, PaymentDetail, PaymentsOverview } from "@/lib/payments/types";
import { pendingPlace, pendingText } from "@/lib/home/describe";
import { placeOf, readOpened } from "@/lib/notifications/open";

const t: Translate = (key, values) => text(key, "es-ES", values);
const es = "es-ES";
const said = (s: string | undefined) => s?.replaceAll("\u00a0", " ");
const payment = (more: Partial<FamilyPayment> = {}): FamilyPayment => ({
  id: "p", member: { id: "nora", name: "Nora", isMe: false }, kind: "fee", title: "Cuota de ronda", amountCents: 5400, dueDate: "2026-11-15", status: "pending", overdue: false, ...more,
});
const overview = (more: Partial<PaymentsOverview> = {}): PaymentsOverview => ({ toPayCents: 0, toPay: [], inReview: [], history: [], ...more });
const detail = (more: Partial<PaymentDetail> = {}): PaymentDetail => ({ payment: payment(), reference: "CUT26-LHC-7QD", baseCents: 6000, siblingDiscountCents: 600, proofs: [], canSend: true, ...more });

describe("a payment, in words", () => {
  it("is lilac only when something is wrong, and says it", () => {
    expect(toPayState(payment())).toEqual({ tone: "open" });
    expect(toPayState(payment({ overdue: true }))).toEqual({ tone: "asks", text: "payments.overdue" });
  });
  it("asks for another proof before saying it is late", () => {
    expect(toPayState(payment({ status: "rejected", overdue: true }))).toEqual({ tone: "asks", text: "payments.anotherProof" });
  });
  it("says whose it is, and which part", () => {
    expect(toPayDetail(t, payment({ instalment: { position: 1, of: 3 } }))).toBe("Nora, plazo 1 de 3");
    expect(toPayDetail(t, payment({ member: { id: "me", name: "Sofía", isMe: true } }))).toBe("Tú");
    expect(said(reviewDetail(t, es, payment({ sentAt: "2026-11-03T18:20:00Z" })))).toBe("Nora, enviado el 3 nov");
    expect(said(paidDetail(t, es, payment({ paidAt: "2026-10-14T16:00:00Z" })))).toBe("Nora, 14 oct");
  });
  it("tells the day, the account and the amount to be read and to be copied", () => {
    expect(said(fullDay(es, "2026-11-15"))).toBe("domingo 15 de noviembre");
    expect(said(shortMonth(es, "2026-11-15"))).toBe("nov");
    expect(said(readableIban("ES9121000418450200051332"))).toBe("ES91 2100 0418 4502 0005 1332");
    expect([plainAmount(es, 5400), plainAmount(es, 123456)]).toEqual(["54,00", "1234,56"]);
  });
  it("tells where the amount comes from, and the discount only if there is one", () => {
    const part = payment({ instalment: { position: 1, of: 3 } });
    expect(breakdown(t, es, detail({ payment: part })).map((r) => r.map(said))).toEqual([["Plazo 1 de 3", "60 €"], ["Descuento por hermanos", "−6 €"]]);
    expect(breakdown(t, es, detail({ siblingDiscountCents: 0, baseCents: 5400 })).map((r) => r.map(said))).toEqual([["Cuota de ronda", "54 €"]]);
  });
});

describe("the list", () => {
  it("joins what has the same last day, in the server's order", () => {
    const days = byDueDate([payment({ id: "a", dueDate: "2026-11-10" }), payment({ id: "b" }), payment({ id: "c" })]);
    expect(days.map((d) => [d.day, d.payments.map((p) => p.id)])).toEqual([["2026-11-10", ["a"]], ["2026-11-15", ["b", "c"]]]);
  });
  it("is empty only if there has never been anything", () => {
    expect(isEmpty(overview({ history: [{ id: "r", name: "2026–27", payments: [] }] }))).toBe(true);
    expect(isEmpty(overview({ inReview: [payment()] }))).toBe(false);
  });
  it("offers the next that waits for a transfer, never one that needs another proof", () => {
    const o = overview({ toPay: [payment({ id: "done" }), payment({ id: "again", status: "rejected" }), payment({ id: "next" })] });
    expect(nextToPay(o, payment({ id: "done" }))?.id).toBe("next");
    expect(nextToPay(overview({ toPay: [payment({ id: "done" })] }), payment({ id: "done" }))).toBeUndefined();
    expect(nextToPay(undefined, payment())).toBeUndefined();
  });
  it("takes the last proof of each kind", () => {
    const at = (id: string, status: "sent" | "rejected", sentAt: string) => ({ id, status, sentAt, sentByMe: true });
    const d = detail({ proofs: [at("1", "rejected", "2026-11-01T10:00:00Z"), at("2", "rejected", "2026-11-02T10:00:00Z"), at("3", "sent", "2026-11-03T10:00:00Z")] });
    expect([rejectedProof(d)?.id, sentProof(d)?.id]).toEqual(["2", "3"]);
  });
});

describe("what is paid in parts", () => {
  const part = (position: number, more: Partial<FamilyPayment> = {}) => payment({ id: `part-${position}`, instalment: { position, of: 3 }, amountCents: 6500, dueDate: `2027-0${position}-28`, ...more });
  const left = (...positions: number[]) => ({
    paymentId: `part-${positions[0]}`, reference: "R", amountCents: positions.length * 6500,
    payments: positions.map((position) => ({ id: `part-${position}`, instalment: { position, of: 3 }, amountCents: 6500, dueDate: `2027-0${position}-28` })),
  });
  it("is in the list once, by the part that comes next, and nothing that is wrong is hidden", () => {
    const ids = (...toPay: FamilyPayment[]) => owedNow(toPay).map((p) => p.id);
    expect(ids(part(2), part(3), payment({ id: "other" }))).toEqual(["part-2", "other"]);
    expect(ids(part(1), part(2, { member: { id: "mario", name: "Mario", isMe: false } }))).toEqual(["part-1", "part-2"]);
    expect(ids(part(1, { overdue: true }), part(2, { overdue: true }), part(3))).toEqual(["part-1", "part-2"]);
    // Two things with the same name are two.
    expect(ids(part(1), part(1, { id: "another" }))).toEqual(["part-1", "another"]);
  });
  it("can be paid by the next part or all that is left, and says what each one means", () => {
    const ways = waysToPay(t, es, detail({ payment: part(2), remaining: left(2, 3) }))!;
    expect([ways.next.title, said(ways.next.detail), ways.next.cents]).toEqual(["Este plazo", "Queda otro de 65 € hasta el 28 de marzo", 6500]);
    expect([ways.all.title, ways.all.detail, ways.all.cents]).toEqual(["Todo lo que queda", "Los plazos 2 y 3 en una transferencia", 13000]);
    const fresh = waysToPay(t, es, detail({ payment: part(1), remaining: left(1, 2, 3) }))!;
    expect([fresh.next.title, fresh.next.detail]).toEqual(["El primer plazo", "Quedan otros 2, el último hasta el 28 de marzo"]);
    expect([fresh.all.title, fresh.all.detail]).toEqual(["Todo de una vez", "Los 3 plazos en una transferencia"]);
    expect(waysToPay(t, es, detail({ payment: part(3) }))).toBeUndefined();
    // Another part than the next one is only paid on its own.
    expect(waysToPay(t, es, detail({ payment: part(3), remaining: left(2, 3) }))).toBeUndefined();
  });
  it("in one transfer, says which parts and the whole amount", () => {
    const together = (paymentId: string, payments: number) => ({ paymentId, reference: "R", amountCents: payments * 6500, payments });
    expect(toPayDetail(t, part(2, { together: together("part-2", 2) }))).toBe("Nora, plazos 2 y 3 de 3");
    expect(toPayDetail(t, part(1, { together: together("part-1", 3) }))).toBe("Nora, los 3 plazos");
    // One in the middle was not asked for any more.
    expect(toPayDetail(t, part(1, { together: together("part-1", 2) }))).toBe("Nora, 2 plazos");
    expect(goesInTransfer(t, detail({ payment: part(2), remaining: left(2, 3) }), true)).toBe("Nora, plazos 2 y 3 de 3");
    expect(goesInTransfer(t, detail({ payment: part(2), remaining: left(2, 3) }), false)).toBe("Nora, plazo 2 de 3");
    expect(amountOf(part(2, { together: together("part-2", 2) }))).toBe(13000);
    expect(onePerTransfer([part(2, { together: together("part-2", 2) }), part(3, { together: together("part-2", 2) }), part(1)]).map((p) => p.id)).toEqual(["part-2", "part-1"]);
  });
  it("after one part, the next thing is offered and not its next part", () => {
    expect(nextToPay(overview({ toPay: [part(2), part(3)] }), part(1))).toBeUndefined();
    expect(nextToPay(overview({ toPay: [part(2), payment({ id: "other", title: "Fular" })] }), part(1))?.id).toBe("other");
  });
});

describe("the payment of an activity", () => {
  const o = overview({
    toPay: [payment({ activityId: "outing", amountCents: 1800 }), payment({ id: "fee" })],
    inReview: [payment({ id: "r", activityId: "outing", member: { id: "mario", name: "Mario", isMe: false }, status: "in-review" })],
  });
  it("is said beside each one's place", () => {
    const mine = ofActivity(o, "outing");
    expect(mine.toPay).toHaveLength(1);
    expect(said(activityPaymentState(t, es, mine, "nora")?.text)).toBe("Faltan 18 € por pagar");
    expect(activityPaymentState(t, es, mine, "mario")?.text).toBe("Pago en revisión");
    expect(activityPaymentState(t, es, mine, "sofia")).toBeUndefined();
    expect(ofActivity(undefined, "outing")).toEqual({ toPay: [], inReview: [] });
  });
});

describe("where it leads", () => {
  const id = "0193f1a0-0000-7000-a000-000000000801";
  it("from the home, to the payment", () => {
    for (const kind of ["payment-to-send", "payment-rejected"]) {
      expect(pendingText({ kind }).title).toBe("home.kind.payment");
      expect(pendingPlace({ kind, target: { screen: "payment", memberIds: ["nora"], referenceId: id, forMe: false } })).toBe(`/pagos/${id}`);
    }
  });
  it("from a notification, to the payment or to all of them", async () => {
    expect(await placeOf(readOpened(`#screen=payment&referenceId=${id}`))).toBe(`/pagos/${id}`);
    expect(await placeOf(readOpened("#screen=payments"))).toBe("/pagos");
    expect(await placeOf(readOpened("#screen=payment&referenceId=../../x"))).toBe("/pagos");
  });
});

describe("sending a proof", () => {
  const chosen: ChosenProof = { id: "proof", blob: new Blob(["12345"]), mimeType: "application/pdf", uploaded: false };
  const upload = { id: "proof", uploadUrl: "https://files.example/x", method: "PUT" as const, headers: {}, expiresAt: "" };
  const tools = () => ({ api: { startProof: vi.fn(async () => upload), sendProof: vi.fn(async () => detail()) }, put: vi.fn(async () => undefined) });
  const signal = () => new AbortController().signal;

  it("uploads it with a name that says nothing, and then sends it", async () => {
    const k = tools();
    const keep = vi.fn();
    await sendProof("p", chosen, k, keep, signal());
    expect(k.api.startProof).toHaveBeenCalledWith("p", { id: "proof", mimeType: "application/pdf", size: 5, name: "justificante.pdf" });
    expect(k.api.sendProof).toHaveBeenCalledWith("p", "proof");
    expect(keep).toHaveBeenLastCalledWith(expect.objectContaining({ id: "proof", uploaded: true }));
  });
  it("says which other parts it pays, if it pays them", async () => {
    const k = tools();
    await sendProof("p", chosen, k, () => undefined, signal(), ["part-3"]);
    expect(k.api.startProof).toHaveBeenCalledWith("p", expect.objectContaining({ alsoPays: ["part-3"] }));
  });
  it("does not upload it twice when only the last step failed", async () => {
    const k = tools();
    k.api.sendProof.mockRejectedValueOnce(new ApiError("offline", 0));
    let now = chosen;
    const keep = (c: ChosenProof) => void (now = c);
    await expect(sendProof("p", now, k, keep, signal())).rejects.toMatchObject({ code: "offline" });
    await sendProof("p", now, k, keep, signal());
    expect(k.put).toHaveBeenCalledTimes(1);
    expect(k.api.sendProof.mock.calls).toEqual([["p", "proof"], ["p", "proof"]]);
  });
  it("starts again with another id if what was uploaded cannot be used", async () => {
    const k = tools();
    k.api.sendProof.mockRejectedValueOnce(new ApiError("file-not-uploaded", 409));
    let now = chosen;
    await expect(sendProof("p", now, k, (c) => void (now = c), signal())).rejects.toBeInstanceOf(ApiError);
    expect(now.uploaded).toBe(false);
    expect(now.id).not.toBe("proof");
  });
  it("sends nothing once it is left", async () => {
    const k = tools();
    const leaving = new AbortController();
    k.put.mockImplementation(async () => {
      leaving.abort();
      return undefined;
    });
    await expect(sendProof("p", chosen, k, () => undefined, leaving.signal)).rejects.toBeDefined();
    expect(k.api.sendProof).not.toHaveBeenCalled();
  });
});
