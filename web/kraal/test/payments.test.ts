import { describe, expect, it } from "vitest";
import type { Schemas } from "@/lib/api/client";
import { answeredAt, parseDay } from "@/lib/fake/clock";
import { feeId, paymentId, planId } from "@/lib/fake/payments";
import { FAKE_SECTIONS } from "@/lib/fake/people";
import { PERSONAS } from "@/lib/fake/simulation";
import { catalogue, type Translate } from "@/lib/i18n";
import { euros, writtenAmount } from "@/lib/money";
import { dueDay, historyOf, isIban, percentOf, readableIban, stateOf, titleOf } from "@/lib/payments/describe";
import { discountGap, percentWritten } from "@/lib/payments/discount-draft";
import { EMPTY_FEE, feeGap, newFeeOf, termsOf } from "@/lib/payments/fee-draft";
import { changedLines, draftOfPlan, planGap } from "@/lib/payments/plan-draft";
import { attendedAt } from "@/lib/requests/areas";
import { uuidv7 } from "@/lib/uuid";
import { ask as asking, newWorld as startWorld, refusal } from "./contract";

const t: Translate = (key, values) => catalogue.text(key, "es-ES", values);
const DAY = "2026-11-03";
const on = <T>(work: () => T): T => answeredAt(parseDay(DAY), work);
const ask = <T = unknown>(...args: Parameters<typeof asking>): T => on(() => asking<T>(...args));
const newWorld = () => on(startWorld);

type Detail = Schemas["KraalPaymentDetail"];
type Page = Schemas["KraalPayments"];
type Fee = Schemas["Fee"];
type Plan = Schemas["PaymentPlan"];
const PAYMENTS = "/v1/kraal/payments";
const one = (n: number, action = "") => `${PAYMENTS}/${paymentId(n)}${action}`;
const list = (query: Record<string, string>, world = newWorld()) => ask<Page>("GET", PAYMENTS, { world, query }).payments;

describe("how it is said", () => {
  it("amounts, with cents only if they have them, and thousands always apart", () => {
    expect([1800, 1850, 264600].map((cents) => euros(cents).replace(/\s/g, " "))).toEqual(["18 €", "18,50 €", "2.646 €"]);
    expect([1800, 1850].map(writtenAmount)).toEqual(["18", "18,50"]);
  });
  it("days, parts and percentages", () => {
    expect(dueDay("2026-11-15")).toBe("15 nov");
    expect(titleOf(t, { title: "Cuota", instalment: { position: 1, of: 3 } })).toBe("Cuota, 1 de 3");
    expect(titleOf(t, { title: "Cuota", instalment: { position: 1, of: 1 } })).toBe("Cuota");
    // Not 100 with something left to come in.
    expect(percentOf({ paidCents: 9999, askedCents: 10000 })).toBe(99);
    expect(percentOf({ paidCents: 0, askedCents: 0 })).toBe(0);
  });
  it("one state for each payment: what waits for the treasury is warm", () => {
    const refund = { reason: "signup-cancelled" as const, since: "2026-11-01T10:00:00Z" };
    expect(stateOf(t, { status: "paid", overdue: false, refund })).toEqual({ kind: "action", label: "Por devolver" });
    expect(stateOf(t, { status: "paid", overdue: false, refund: { ...refund, outcome: "refunded" } }).label).toBe("Devuelto");
    expect(stateOf(t, { status: "paid", overdue: false, refund: { ...refund, outcome: "not-refunded" } }).label).toBe("Pagado");
    expect(stateOf(t, { status: "rejected", overdue: true })).toEqual({ kind: "action", label: "Fuera de plazo" });
    expect(stateOf(t, { status: "pending", overdue: false }).kind).toBe("neutral");
  });
  it("what has happened, the last thing first and without anybody's name", () => {
    const detail = ask<Detail>("GET", one(6), { world: newWorld() });
    expect(historyOf(t, detail).map(({ what }) => what)).toEqual(["Se canceló la inscripción", "El kraal lo marcó pagado", "La familia envió el justificante", "Se pidió el pago"]);
  });
  it("an account number, in fours and only if its digits are right", () => {
    expect(readableIban("ES9121000418450200051332")).toBe("ES91 2100 0418 4502 0005 1332");
    expect(["ES91 2100 0418 4502 0005 1332", "es9121000418450200051332", "ES92 2100 0418 4502 0005 1332", "ES91 2100", ""].map(isIban)).toEqual([true, true, false, false, false]);
  });
  it("the bell leads to the proofs", () => expect(attendedAt({ key: "payments", inbox: { name: "payments", filter: {} } })).toBe("/pagos/justificantes"));
});

describe("a fee being written", () => {
  const draft = { ...EMPTY_FEE, title: " Cuota ", amount: "180", dates: ["2026-11-15", "2027-01-31"] };
  it("says the first thing that is missing, and where", () => {
    expect(feeGap(EMPTY_FEE, DAY)).toEqual({ gap: "no-title", field: "title" });
    expect(feeGap({ ...draft, amount: "0" }, DAY)?.gap).toBe("no-amount");
    expect(feeGap({ ...draft, amount: "10001" }, DAY)?.gap).toBe("no-amount");
    expect(feeGap({ ...draft, isForAll: false }, DAY)?.gap).toBe("no-sections");
    expect(feeGap({ ...draft, dates: ["2026-11-02"] }, DAY)).toEqual({ gap: "past-date", field: "date-0" });
    expect(feeGap({ ...draft, dates: ["2026-11-15", "2026-11-15"] }, DAY)).toEqual({ gap: "date-order", field: "date-1" });
    expect(feeGap(draft, DAY)).toBeUndefined();
  });
  it("asks the server how much it is before it has a name", () => {
    expect(termsOf({ ...draft, title: "" }, DAY)).toEqual({ amountCents: 18000, allSections: true, sectionIds: [], dueDates: draft.dates, siblingDiscount: true });
    expect(termsOf({ ...draft, amount: "" }, DAY)).toBeUndefined();
    expect(newFeeOf("x", draft, DAY).title).toBe("Cuota");
  });
});

describe("a plan being adjusted", () => {
  const plan = on(() => ask<{ plans: Plan[] }>("GET", "/v1/kraal/payment-plans", { world: newWorld() })).plans[0]!;
  const draft = draftOfPlan(plan);
  const withLine = (part: object) => ({ reason: "Beca", lines: draft.lines.map((line, n) => (n === 0 ? { ...line, ...part } : line)) });
  it("sends only what has changed, and 0 leaves a payment out", () => {
    expect(changedLines(plan, draft)).toEqual([]);
    expect(changedLines(plan, withLine({ amount: "0" }))).toEqual([{ id: plan.lines[0]!.id, amountCents: 0, dueDate: plan.lines[0]!.dueDate }]);
  });
  it("an empty amount is not zero", () => expect(planGap(plan, withLine({ amount: "" }), DAY)).toEqual({ gap: "no-amount", field: "amount-0" }));
  it("a new day cannot have gone by, but the one it had can", () => {
    expect(planGap(plan, withLine({ dueDate: "2026-11-01" }), DAY)?.gap).toBe("past-date");
    expect(planGap(plan, withLine({ amount: "20" }), "2027-12-01")).toBeUndefined();
  });
  it("needs a reason", () => expect(planGap(plan, draft, DAY)?.gap).toBe("no-reason"));
});

describe("the discount being written", () => {
  it("is a whole number up to 90, and never less for whoever has more siblings", () => {
    expect(["10", "10 %", "0", "91", "1,5", ""].map(percentWritten)).toEqual([10, 10, 0, undefined, undefined, undefined]);
    expect(discountGap({ two: "20", three: "10" })).toEqual({ field: "three", gap: "order" });
    expect(discountGap({ two: "x", three: "10" })).toEqual({ field: "two", gap: "range" });
    expect(discountGap({ two: "10", three: "10" })).toBeUndefined();
  });
});

describe("the invented server", () => {
  it("handles the money only for the treasury and the group's coordination", () => {
    const world = newWorld();
    for (const persona of PERSONAS) {
      const see = () => ask("GET", "/v1/kraal/payments-summary", { world, persona });
      if (persona === "treasurer" || persona === "group-coordinator") expect(see()).toMatchObject({ inReview: 3, refundsDue: 1, plansToConfirm: 2, overdue: 2 });
      else expect(refusal(see)).toBe("forbidden");
    }
  });
  it("finds by name without accents, concept, and reference with hyphens or without", () => {
    expect(list({ search: "marin" }).map(({ member }) => member.name)).toEqual(["Hugo"]);
    expect(list({ search: "cut26lhc" })).toHaveLength(1);
    expect(list({ search: "CUT26-LHC-7QD" })).toHaveLength(1);
    expect(list({ status: "overdue" })).toHaveLength(2);
    expect(list({ status: "refund-due" })).toHaveLength(1);
  });
  it("a proof is answered once, and gives a receipt", () => {
    const world = newWorld();
    const { proofs } = ask<Detail>("GET", one(1), { world });
    const body = { proofId: proofs[0]!.id };
    expect(ask<Detail>("POST", one(1, "/verify"), { world, body })).toMatchObject({ payment: { status: "paid" }, receipt: { number: "2026/0064" } });
    expect(refusal(() => ask("POST", one(1, "/reject"), { world, body: { ...body, familyMessage: "No" } }))).toBe("payment-not-open");
  });
  it("what waits for an answer cannot stop being asked for", () => {
    const world = newWorld();
    expect(refusal(() => ask("POST", one(1, "/cancel"), { world }))).toBe("payment-not-open");
    expect(ask<Detail>("POST", one(8, "/cancel"), { world }).payment.status).toBe("cancelled");
  });
  it("a refund is written down once", () => {
    const world = newWorld();
    ask("POST", one(6, "/refund"), { world, body: { outcome: "refunded" } });
    expect(refusal(() => ask("POST", one(6, "/refund"), { world, body: { outcome: "not-refunded" } }))).toBe("refund-not-due");
  });
  it("the parts add up to the total, with the first ones larger, and saving nothing", () => {
    const world = newWorld();
    const terms = { amountCents: 10000, allSections: false, sectionIds: [FAKE_SECTIONS.cubs.id], dueDates: ["2026-11-15", "2026-12-15", "2027-01-15"], siblingDiscount: true };
    const { members, shares } = ask<Schemas["FeePreview"]>("POST", "/v1/kraal/fees/preview", { world, body: terms });
    expect(shares.reduce((sum, share) => sum + share.members, 0)).toBe(members);
    expect(shares.map(({ totalCents }) => totalCents)).toEqual([10000, 9000, 8000]);
    expect(shares[0]!.instalments.map(({ amountCents }) => amountCents)).toEqual([3334, 3333, 3333]);
    expect(ask<{ fees: Fee[] }>("GET", "/v1/kraal/fees", { world }).fees).toHaveLength(3);
  });
  it("creating it twice with the same id makes one; closing it can cancel what nobody has paid", () => {
    const world = newWorld();
    const body = { id: uuidv7(), title: "Seguro", amountCents: 1200, allSections: true, sectionIds: [], dueDates: ["2026-12-01"], siblingDiscount: false };
    for (let n = 0; n < 2; n++) ask("POST", "/v1/kraal/fees", { world, body });
    expect(ask<{ fees: Fee[] }>("GET", "/v1/kraal/fees", { world }).fees).toHaveLength(4);
    ask("POST", `/v1/kraal/fees/${feeId(1)}/close`, { world, body: { cancelUnpaid: true } });
    expect(ask<Detail>("GET", one(8), { world }).payment.status).toBe("cancelled");
    expect(ask<Detail>("GET", one(1), { world }).payment.status).toBe("in-review");
  });
  it("a plan is confirmed as it was seen, and then it is no longer there", () => {
    const world = newWorld();
    const plan = `/v1/kraal/payment-plans/${planId(1)}`;
    const { lines } = ask<{ plans: Plan[] }>("GET", "/v1/kraal/payment-plans", { world }).plans[0]!;
    ask("PUT", plan, { world, body: { version: 1, reason: "Beca", lines: [{ id: lines[0]!.id, amountCents: 0, dueDate: lines[0]!.dueDate }] } });
    expect(refusal(() => ask("POST", `${plan}/confirm`, { world, body: { version: 1 } }))).toBe("payment-plan-changed");
    expect(ask<Plan>("POST", `${plan}/confirm`, { world, body: { version: 2 } }).totalCents).toBe(10800);
    expect(ask<{ plans: Plan[] }>("GET", "/v1/kraal/payment-plans", { world }).plans).toHaveLength(1);
  });
  it("without an account nothing can be asked for, and changing it can need signing in again", () => {
    const world = newWorld();
    const { id: memberId } = ask<Schemas["PayingMembers"]>("GET", "/v1/kraal/payment-members", { world }).members[0]!;
    const body = { id: uuidv7(), memberId, title: "Fular", amountCents: 900, dueDate: "2026-11-20" };
    const account = `/v1/kraal/treasury-settings/accounts/${uuidv7()}`;
    const written = { holder: "Grupo", iban: "ES91 2100 0418 4502 0005 1332" };
    expect(refusal(() => ask("POST", PAYMENTS, { world, scenario: "no-account", body }))).toBe("group-account-missing");
    expect(refusal(() => ask("PUT", account, { world, scenario: "sign-in-again", body: written }))).toBe("sign-in-again-required");
    ask("PUT", account, { world, scenario: "no-account", body: written });
    expect(ask<Detail>("POST", PAYMENTS, { world, scenario: "no-account", body }).payment.title).toBe("Fular");
  });
});
