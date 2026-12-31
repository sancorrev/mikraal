import { addDays } from "../activities/days";
import type { Schemas } from "../api/client";
import { instant, today } from "./clock";
import { samplePdf } from "./files";
import { FakeProblem, now, ok, type FakeRequest, type Operation, type Operations } from "./operation";
import type { FakeOrder, FakeOrderForm } from "./orders";
import { FAKE_GROUP, FAKE_PEOPLE, FAKE_SECTIONS } from "./people";

type Payment = Schemas["KraalPayment"];
type Detail = Schemas["KraalPaymentDetail"];
type Member = Schemas["PayingMember"];
type Fee = Schemas["Fee"];
type Plan = Schemas["PaymentPlan"];
type Discount = Schemas["SiblingDiscount"];
type Step = Schemas["PaymentStep"];
type Source = Schemas["PaymentSource"];
type Movement = Schemas["LedgerMovement"];

/** With what it is of, that the contract only tells in the table. */
type FakePayment = Detail & { feeId?: string; source?: Source };

export interface FakeTreasury {
  account?: Schemas["GroupAccount"];
  siblingDiscount: Discount;
  payments: FakePayment[];
  /** The other parts of the round's fee: only the table of who has paid shows them, so that the list stays short. */
  later: FakePayment[];
  movements: Movement[];
  /** What each marking by hand did, by its id: the parts that share a receipt go back together. */
  marks: { id: string; paymentIds: readonly string[]; before: Payment["status"][] }[];
  orderForms: FakeOrderForm[];
  orders: FakeOrder[];
  fees: Fee[];
  plans: Plan[];
  receipts: number;
}

const { cubs, troop } = FAKE_SECTIONS;
const id = (kind: string, n: number) => `0193f1a0-0000-7000-8000-0000${kind}${String(n).padStart(6, "0")}`;
export const paymentId = (n: number) => id("fa", n);
export const feeId = (n: number) => id("fb", n);
export const planId = (n: number) => id("fc", n);

const PEOPLE: readonly Member[] = "Nora Molina|Hugo Marín|Vera Costa|Aitor Ruiz|Lola Vidal|Unai Soto|Alba Ferrer|Mario Molina|Leo Navarro|Irene Pardo|Marc Oliva|Sara Benet|Julia Roca|Bruno Sáez"
  .split("|")
  .map((whole, n) => ({ id: id("fd", n + 1), name: whole.split(" ")[0]!, surnames: whole.split(" ")[1]!, section: [2, 4, 6, 7, 9, 11, 12].includes(n) ? cubs : troop }));
const NEW_PEOPLE: readonly Member[] = [
  { id: id("fd", 90), name: "Teo", surnames: "Blanco", section: troop },
  { id: id("fd", 91), name: "Olivia", surnames: "Ramos", section: cubs },
];
/** Left the group with something paid: what they paid stays. */
const LEFT = PEOPLE[12]!.id;
export const personOf = (whole: string) => PEOPLE.find(({ name, surnames }) => `${name} ${surnames}` === whole)!;

export interface Sample {
  who: string;
  title: string;
  reference: string;
  cents: number;
  /** In days from today, like the rest. */
  due: number;
  status: Payment["status"];
  kind?: Payment["kind"];
  part?: number;
  discount?: number;
  sent?: number;
  /** A proof that was not good enough came before. */
  message?: string;
  receipt?: number;
  refund?: boolean;
  feeId?: string;
  source?: Source;
  isPicture?: boolean;
}

export function sample(n: number, one: Sample): FakePayment {
  const at = (days: number, hour = "17:20") => `${addDays(today(), days)}T${hour}:00Z`;
  const { who, title, reference, cents, due, status, kind = "fee", part, discount = 0, sent, message, receipt, refund, feeId: fee, source, isPicture } = one;
  const member = personOf(who);
  const family = { name: "Eva", surnames: member.surnames };
  const isPaid = status === "paid";
  const proof = (order: number, state: Schemas["KraalProof"]["status"], day: number): Schemas["KraalProof"] => ({
    id: id("fe", n * 10 + order),
    status: state,
    mimeType: isPicture ? "image/jpeg" : "application/pdf",
    sentAt: at(day),
    ...family,
    ...(state === "sent" ? {} : { reviewedAt: at(day + 1, "19:05") }),
    ...(state === "rejected" ? { familyMessage: message } : {}),
  });
  const proofs = [
    ...(sent === undefined ? [] : [proof(2, isPaid ? "accepted" : "sent", sent)]),
    ...(message ? [proof(1, "rejected", (sent ?? 0) - 4)] : []),
  ];
  const steps: Step[] = [{ to: "pending", actor: "kraal", at: at(-30, "18:00") }];
  if (message) steps.push({ from: "pending", to: "in-review", actor: "family", at: at((sent ?? 0) - 4) }, { from: "in-review", to: "rejected", actor: "kraal", at: at((sent ?? 0) - 3, "19:05") });
  if (sent !== undefined) steps.push({ from: message ? "rejected" : "pending", to: "in-review", actor: "family", at: at(sent) });
  if (isPaid) steps.push({ from: "in-review", to: "paid", actor: "kraal", at: at(sent! + 1, "19:05") });
  if (status === "cancelled") steps.push({ from: "pending", to: "cancelled", actor: "system", reason: "signup-cancelled", at: at(-2) });
  return {
    payment: {
      id: paymentId(n), member, kind, title, amountCents: cents, dueDate: addDays(today(), due), status, reference,
      ...(part ? { instalment: { position: part, of: 3 } } : {}),
      overdue: due < 0 && (status === "pending" || status === "rejected"),
      ...(status === "in-review" ? { sentAt: at(sent!) } : {}),
      ...(isPaid ? { paidAt: at(sent! + 1, "19:05") } : {}),
      ...(refund ? { refund: { reason: "signup-cancelled", since: at(-2) } } : {}),
    },
    baseCents: cents + discount,
    siblingDiscountCents: discount,
    ...(isPaid ? { verifiedCents: cents, receipt: { number: `2026/${String(receipt).padStart(4, "0")}`, issuedAt: at(sent! + 1, "19:05") } } : {}),
    proofs,
    steps,
    ...(fee ? { feeId: fee } : {}),
    ...(source ? { source } : {}),
  };
}

/** The same without what a family sends: somebody of the treasury said that it was paid. */
function byHand(one: FakePayment, method: Schemas["PaidByHand"]["method"], receivedOn: string): FakePayment {
  const { name, surnames } = FAKE_PEOPLE.treasurer;
  const recordedAt = `${receivedOn}T19:05:00Z`;
  return {
    ...one,
    payment: { ...one.payment, byHand: { method, receivedOn } },
    proofs: [],
    steps: [one.steps[0]!, { from: "pending", to: "paid", actor: "kraal", at: recordedAt }],
    handRecords: [{ method, receivedOn, name, surnames, recordedAt, receiptNumber: one.receipt!.number }],
  };
}

const sourceId = (n: number) => id("f8", n);
const ROUND: Source = { id: feeId(1), kind: "fee", title: "Cuota de ronda" };
const JOIN: Source = { id: feeId(2), kind: "fee", title: "Matrícula" };
const AUTUMN: Source = { id: sourceId(1), kind: "activity", title: "Acampada de otoño" };
const PLANETARIUM: Source = { id: sourceId(2), kind: "activity", title: "Salida al planetario" };
const SOURCES: readonly Source[] = [AUTUMN, ROUND, PLANETARIUM, JOIN];

const ROUND_FEE = { title: "Cuota de ronda", part: 1, due: 12, feeId: feeId(1), source: ROUND };
const JOINING = { title: "Matrícula", cents: 2500, due: -19, feeId: feeId(2), source: JOIN };
const OUTING = { source: AUTUMN, title: "Acampada de otoño", kind: "activity" as const, cents: 1800, due: 7 };

/** One of each kind, with its days told from the group's today. */
export function fakeTreasury(): FakeTreasury {
  const day = (n: number) => addDays(today(), n);
  const samples: readonly Sample[] = [
    { ...ROUND_FEE, who: "Nora Molina", cents: 5400, discount: 600, status: "in-review", sent: -3, reference: "CUT26-LHC-7QD" },
    { ...ROUND_FEE, who: "Hugo Marín", cents: 6000, status: "in-review", sent: -2, isPicture: true, reference: "CUT26-M4T-2PK", message: "En la foto no se lee el importe. Haz otra más de cerca." },
    { ...OUTING, who: "Vera Costa", status: "in-review", sent: -1, reference: "ACA26-9FX-R3B" },
    { who: "Aitor Ruiz", title: "Fular de la sección", kind: "individual", cents: 900, due: -5, status: "pending", reference: "FUL26-T7K-4WN" },
    { ...JOINING, who: "Lola Vidal", status: "pending", reference: "MAT26-C8Q-H5J" },
    { who: "Unai Soto", title: "Salida al planetario", kind: "activity", source: PLANETARIUM, cents: 1200, due: -11, status: "paid", sent: -14, receipt: 57, refund: true, reference: "SAL26-V6D-3XE" },
    { ...OUTING, who: "Alba Ferrer", status: "rejected", message: "Es el de otra transferencia. Envía el de los 18 €.", reference: "ACA26-K2M-8GT" },
    { ...ROUND_FEE, who: "Mario Molina", cents: 5400, discount: 600, status: "pending", reference: "CUT26-P9R-5ZC" },
    { ...ROUND_FEE, who: "Leo Navarro", cents: 6000, status: "pending", reference: "CUT26-E3H-6YV" },
    { ...ROUND_FEE, who: "Irene Pardo", cents: 6000, status: "pending", reference: "CUT26-W5N-9KA" },
    { ...ROUND_FEE, who: "Marc Oliva", cents: 4800, discount: 1200, status: "pending", reference: "CUT26-D7B-2MS" },
    { ...JOINING, who: "Sara Benet", status: "paid", sent: -22, receipt: 41, reference: "MAT26-X4G-7LP" },
    { ...JOINING, who: "Julia Roca", status: "paid", sent: -24, receipt: 38, reference: "MAT26-R8U-4DF" },
    { ...ROUND_FEE, who: "Bruno Sáez", cents: 6000, status: "pending", reference: "CUT26-Y6J-3QH" },
    { ...OUTING, who: "Bruno Sáez", status: "cancelled", reference: "ACA26-F4C-6WU" },
  ];
  // Nora's family has paid the three parts at once.
  const isWhole = (one: Sample) => one.who === "Nora Molina" && one.source === ROUND;
  const together = ({ cents, reference }: Sample, n: number) => ({ paymentId: paymentId(n + 1), reference, amountCents: 3 * cents, payments: 3 });
  const inOne = (detail: FakePayment, one: Sample, n: number): FakePayment => (isWhole(one) ? { ...detail, payment: { ...detail.payment, together: together(one, n) } } : detail);
  const firstParts = samples.map((one, n) => ({ ...one, n })).filter(({ source }) => source === ROUND);
  const laterParts = firstParts.flatMap((first) => {
    const { n, ...one } = first;
    const { who, cents, discount, reference } = one;
    const state = isWhole(one) ? { status: one.status, sent: one.sent } : { status: "pending" as const };
    return [2, 3].map((part) =>
      inOne(sample(100 * part + n, { ...ROUND_FEE, ...state, who, cents, part, due: part === 2 ? 89 : 178, reference: `${reference.slice(0, -1)}${part}`, ...(discount ? { discount } : {}) }), one, n),
    );
  });
  // Whoever is only in the table: paid whole or in part, with a proof or by hand.
  const already = ({ who, parts, paid, method }: { who: string; parts: number; paid: number; method?: Schemas["PaidByHand"]["method"] }, n: number) =>
    Array.from({ length: parts }, (_, at): FakePayment => {
      const part = at + 1;
      const isPaid = part <= paid;
      const one = sample(1000 + 10 * n + part, {
        ...ROUND_FEE, who, cents: 6000, part, due: [12, 89, 178][at]!, status: isPaid ? "paid" : "pending", reference: `CUT26-Q${n}H-4N${part}`, ...(isPaid ? { sent: -9, receipt: 58 + n } : {}),
      });
      return isPaid && method ? byHand(one, method, day(-8)) : one;
    });
  const settled = [
    { who: "Sara Benet", parts: 3, paid: 3, method: "cash" as const },
    { who: "Vera Costa", parts: 3, paid: 3 },
    { who: "Julia Roca", parts: 1, paid: 1 },
    { who: "Unai Soto", parts: 3, paid: 1, method: "transfer" as const },
  ].map(already);
  const movement = (n: number, kind: Movement["kind"], concept: string, amountCents: number, days: number, more: Partial<Movement> = {}): Movement => ({
    id: id("f7", n), kind, concept, amountCents, date: day(days), recordedAt: `${day(days)}T19:10:00Z`, ...more,
  });
  const roundName = FAKE_GROUP.round.name;
  const whole = { allSections: true, sections: [], roundName, createdAt: `${day(-30)}T18:00:00Z` };
  const line = (n: number, title: string, part: number | undefined, due: number, baseCents: number, siblingDiscountCents: number): Plan["lines"][number] => ({
    id: id("ff", n), title, ...(part ? { instalment: { position: part, of: 3 } } : {}), dueDate: day(due), baseCents, siblingDiscountCents, amountCents: baseCents - siblingDiscountCents, adjusted: false,
  });
  const plan = (n: number, member: Member, siblings: number, since: number, off: number): Plan => {
    const lines = [line(n * 10 + 1, "Matrícula", undefined, 12, 2500, 0), line(n * 10 + 2, "Cuota de ronda", 2, 89, 6000, off), line(n * 10 + 3, "Cuota de ronda", 3, 178, 6000, off)];
    return { id: planId(n), version: 1, status: "proposed", member, siblings, lines, totalCents: total(lines), proposedAt: `${day(since)}T18:30:00Z` };
  };
  return {
    account: { id: id("f9", 1), holder: "Grupo Scout Brezo 214", iban: "ES9121000418450200051332", since: "2026-09-01T10:00:00Z" },
    siblingDiscount: { twoPercent: 10, threeOrMorePercent: 20 },
    payments: samples.map((one, n) => inOne(sample(n + 1, one), one, n)),
    later: [...laterParts, ...settled.flat()],
    movements: [
      movement(1, "expense", "Alquiler del local", 12000, -1),
      movement(2, "expense", "Material de los talleres", 3850, -4),
      movement(3, "income", "Subvención del ayuntamiento", 30000, -13),
      movement(4, "expense", "Autobús al planetario", 9600, -15, { source: PLANETARIUM }),
      movement(5, "expense", "Autobús al planetario", 6900, -16, { source: PLANETARIUM, voidedAt: `${day(-15)}T19:00:00Z`, voidReason: "El importe estaba mal" }),
    ],
    marks: settled
      .map((parts, n) => ({ id: id("f5", n), paymentIds: parts.filter(({ payment }) => payment.byHand).map(({ payment }) => payment.id) }))
      .map((mark) => ({ ...mark, before: mark.paymentIds.map(() => "pending" as const) })),
    // `withOrders` puts them.
    orderForms: [],
    orders: [],
    fees: [
      { ...whole, id: feeId(1), title: "Cuota de ronda", amountCents: 18000, instalments: [12, 89, 178].map((due, n) => ({ position: n + 1, dueDate: day(due), amountCents: 6000 })), siblingDiscount: true, status: "active", members: 52, askedCents: 882000, paidCents: 264600 },
      { ...whole, id: feeId(2), title: "Matrícula", amountCents: 2500, instalments: [{ position: 1, dueDate: day(-19), amountCents: 2500 }], siblingDiscount: false, status: "active", members: 52, askedCents: 130000, paidCents: 125000 },
      { ...whole, id: feeId(3), title: "Fular de la sección", amountCents: 900, allSections: false, sections: [cubs, troop], instalments: [{ position: 1, dueDate: day(-5), amountCents: 900 }], siblingDiscount: false, status: "closed", members: 14, askedCents: 12600, paidCents: 11700 },
    ],
    plans: [plan(1, NEW_PEOPLE[0]!, 1, -2, 600), plan(2, NEW_PEOPLE[1]!, 0, -1, 0)],
    receipts: 63,
  };
}

const total = (lines: Plan["lines"]) => lines.reduce((sum, { amountCents }) => sum + amountCents, 0);

// ---- Who handles the money, and what the group has set up

/** The money of the group, only for whoever handles it. In `no-account`, it has just started. */
export function moneyOf({ persona, world, scenario }: FakeRequest): FakeTreasury {
  if (!FAKE_PEOPLE[persona].reach.payments) throw new FakeProblem(403, "forbidden");
  const { treasury } = world;
  if (scenario === "no-account" && treasury.receipts > 0) Object.assign(treasury, { account: undefined, payments: [], later: [], movements: [], orderForms: [], orders: [], fees: [], plans: [], receipts: 0 });
  return treasury;
}

export function withAccount(request: FakeRequest): FakeTreasury {
  const money = moneyOf(request);
  if (!money.account) throw new FakeProblem(409, "group-account-missing");
  return money;
}

const settingsOf = ({ account, siblingDiscount }: FakeTreasury) => ok<Schemas["GroupTreasurySettings"]>({ ...(account ? { account } : {}), siblingDiscount });

const settings: Operation = (request) => settingsOf(moneyOf(request));

const changeAccount: Operation = (request) => {
  const money = moneyOf(request);
  if (request.scenario === "sign-in-again") throw new FakeProblem(403, "sign-in-again-required");
  const { holder, iban } = request.body as { holder: string; iban: string };
  money.account = { id: request.id, holder, iban: iban.replace(/[\s-]/g, "").toUpperCase(), since: now() };
  return settingsOf(money);
};

const changeDiscount: Operation = (request) => {
  const money = moneyOf(request);
  const discount = request.body as Discount;
  if (discount.threeOrMorePercent < discount.twoPercent) throw new FakeProblem(400, "invalid-request", { fields: ["threeOrMorePercent"] });
  money.siblingDiscount = discount;
  return settingsOf(money);
};

// ---- Payments

const isToPay = ({ status }: Payment) => status === "pending" || status === "rejected";
const isRefundDue = ({ refund }: Payment) => refund !== undefined && !refund.outcome;
const plain = (text: string) => text.normalize("NFD").replace(/[\u0300-\u036f-]/g, "").toLowerCase();

export function proofsWaiting(request: FakeRequest) {
  return moneyOf(request).payments.filter(({ payment }) => payment.status === "in-review").map(({ payment }) => payment.sentAt);
}

const summary: Operation = (request) => {
  const { payments, plans } = moneyOf(request);
  const all = payments.map(({ payment }) => payment);
  const toPay = all.filter(isToPay);
  const late = toPay.filter(({ overdue }) => overdue);
  const cents = (some: Payment[]) => some.reduce((sum, { amountCents }) => sum + amountCents, 0);
  return ok<Schemas["PaymentsSummary"]>({
    toPay: toPay.length,
    toPayCents: cents(toPay),
    overdue: late.length,
    overdueCents: cents(late),
    inReview: all.filter(({ status }) => status === "in-review").length,
    refundsDue: all.filter(isRefundDue).length,
    plansToConfirm: plans.filter(({ status }) => status === "proposed").length,
  });
};

const PAGE = 50;
const ORDER: readonly Payment["status"][] = ["in-review", "pending", "rejected", "paid", "cancelled"];

const list: Operation = (request) => {
  const [status, search, before] = ["status", "search", "before"].map((name) => request.query.get(name));
  const wanted = (one: Payment) => (status === "overdue" ? one.overdue : status === "refund-due" ? isRefundDue(one) : !status || one.status === status);
  const matching = moneyOf(request)
    .payments.map(({ payment }) => payment)
    .filter(wanted)
    .filter(({ member, title, reference }) => !search || [`${member.name} ${member.surnames}`, title, reference].some((text) => plain(text).includes(plain(search))))
    .sort((a, b) => ORDER.indexOf(a.status) - ORDER.indexOf(b.status) || (a.status === "in-review" ? a.sentAt!.localeCompare(b.sentAt!) : a.dueDate.localeCompare(b.dueDate)));
  const start = before ? matching.findIndex((one) => one.id === before) + 1 : 0;
  return ok<Schemas["KraalPayments"]>({ payments: matching.slice(start, start + PAGE), hasMore: matching.length > start + PAGE });
};

/** What a payment can be of, for the table and the ledger. */
const sourcesOf = ({ orderForms }: FakeTreasury): Source[] => [...SOURCES, ...orderForms.map(({ id: one, title }) => ({ id: one, kind: "order" as const, title }))];

export const everyPayment = ({ payments, later }: FakeTreasury) => [...payments, ...later];

function detailOf(request: FakeRequest) {
  const found = everyPayment(moneyOf(request)).find(({ payment }) => payment.id === request.id);
  if (!found) throw new FakeProblem(404, "not-found");
  return found;
}
/** What is only of this server is not told. */
const told = ({ feeId: _, source: __, ...detail }: FakePayment) => ok<Detail>(structuredClone(detail));
const one: Operation = (request) => told(detailOf(request));

export function move(detail: Detail, to: Payment["status"]) {
  detail.steps.push({ from: detail.payment.status, to, actor: "kraal", at: now() });
  detail.payment.status = to;
  if (to !== "pending" && to !== "rejected") detail.payment.overdue = false;
}

const members: Operation = (request) => {
  moneyOf(request);
  return ok<Schemas["PayingMembers"]>({ members: [...PEOPLE].sort((a, b) => a.surnames.localeCompare(b.surnames)) });
};

export const notPast = (date: string, field: string) => {
  if (date < today()) throw new FakeProblem(400, "invalid-request", { fields: [field] });
};

let asked = 0;
const ask: Operation = (request) => {
  const money = withAccount(request);
  const { id: asId, memberId, title, amountCents, dueDate } = request.body as Schemas["NewPayment"];
  const known = money.payments.find(({ payment }) => payment.id === asId);
  if (known) return told(known);
  notPast(dueDate, "dueDate");
  const member = PEOPLE.find((person) => person.id === memberId);
  if (!member) throw new FakeProblem(404, "not-found");
  asked += 1;
  const made: Detail = {
    payment: { id: asId, member, kind: "individual", title, amountCents, dueDate, status: "pending", overdue: false, reference: `PAG26-N${String(asked).padStart(2, "0")}-7RT` },
    baseCents: amountCents,
    siblingDiscountCents: 0,
    proofs: [],
    steps: [{ to: "pending", actor: "kraal", at: now() }],
  };
  money.payments.push(made);
  return told(made);
};

/** A proof that still waits for its answer. In `overtaken`, a colleague has just marked it as paid. */
function reviewable(request: FakeRequest) {
  const detail = detailOf(request);
  if (request.scenario === "overtaken" && detail.payment.status === "in-review") accept(request, detail);
  const proof = detail.proofs.find(({ status }) => status === "sent");
  if (detail.payment.status !== "in-review" || !proof) throw new FakeProblem(409, "payment-not-open");
  return { detail, proof };
}

/** With the others that its transfer pays: they are answered together. */
const paidWith = (request: FakeRequest, detail: FakePayment) =>
  detail.payment.together ? everyPayment(moneyOf(request)).filter(({ payment }) => payment.together?.paymentId === detail.payment.together!.paymentId) : [detail];

function accept(request: FakeRequest, detail: FakePayment) {
  const money = moneyOf(request);
  money.receipts += 1;
  for (const one of paidWith(request, detail)) {
    Object.assign(one.proofs.find(({ status }) => status === "sent")!, { status: "accepted", reviewedAt: now() });
    move(one, "paid");
    one.payment.paidAt = now();
    one.verifiedCents = one.payment.amountCents;
    one.receipt = { number: `${instant().getUTCFullYear()}/${String(money.receipts).padStart(4, "0")}`, issuedAt: now() };
  }
}

const verify: Operation = (request) => {
  const { detail } = reviewable(request);
  accept(request, detail);
  return told(detail);
};

const reject: Operation = (request) => {
  const { detail } = reviewable(request);
  const { familyMessage } = request.body as Schemas["ProofRejection"];
  for (const one of paidWith(request, detail)) {
    Object.assign(one.proofs.find(({ status }) => status === "sent")!, { status: "rejected", reviewedAt: now(), familyMessage });
    move(one, one === detail ? "rejected" : "pending");
    delete one.payment.sentAt;
    delete one.payment.together;
  }
  return told(detail);
};

const cancel: Operation = (request) => {
  const detail = detailOf(request);
  if (detail.payment.status === "cancelled") return told(detail);
  if (!isToPay(detail.payment)) throw new FakeProblem(409, "payment-not-open");
  move(detail, "cancelled");
  return told(detail);
};

const settleRefund: Operation = (request) => {
  const detail = detailOf(request);
  const { refund } = detail.payment;
  if (!refund || refund.outcome) throw new FakeProblem(409, "refund-not-due");
  Object.assign(refund, { outcome: (request.body as Schemas["RefundSettlement"]).outcome, settledAt: now() });
  return told(detail);
};

const receipt: Operation = (request) => {
  if (!detailOf(request).receipt) throw new FakeProblem(404, "not-found");
  return { bytes: samplePdf(), type: "application/pdf" };
};

export const proofFileOf = ({ persona, world }: FakeRequest, token: string) =>
  FAKE_PEOPLE[persona].reach.payments ? world.treasury.payments.flatMap(({ proofs }) => proofs).find((proof) => proof.id === token) : undefined;

const proofLink: Operation = (request) => {
  if (!detailOf(request).proofs.some((proof) => proof.id === request.subId)) throw new FakeProblem(404, "not-found");
  return ok<Schemas["FileLink"]>({ url: `${request.origin}/v1/files/content?token=${request.subId}`, expiresAt: new Date(Date.now() + 300_000).toISOString() });
};

// ---- Fees

/** The cents that are left over go in the first parts. */
function split(cents: number, dueDates: readonly string[]) {
  const each = Math.floor(cents / dueDates.length);
  const left = cents - each * dueDates.length;
  return dueDates.map((dueDate, n) => ({ position: n + 1, dueDate, amountCents: each + (n < left ? 1 : 0) }));
}

function checkTerms({ allSections, sectionIds, dueDates }: Schemas["FeeTerms"]) {
  dueDates.forEach((date) => notPast(date, "dueDates"));
  const isInOrder = dueDates.every((date, n) => n === 0 || date > dueDates[n - 1]!);
  if (!isInOrder || allSections === sectionIds.length > 0) throw new FakeProblem(400, "invalid-request", { fields: [isInOrder ? "sectionIds" : "dueDates"] });
}
const reachedBy = ({ allSections, sectionIds }: Schemas["FeeTerms"]) => PEOPLE.filter(({ section }) => allSections || sectionIds.includes(section!.id));
const siblingsOf = (member: Member) => PEOPLE.filter((other) => other !== member && other.surnames === member.surnames).length;

const preview: Operation = (request) => {
  const { siblingDiscount } = moneyOf(request);
  const terms = request.body as Schemas["FeeTerms"];
  checkTerms(terms);
  const people = reachedBy(terms);
  const cases = [
    { siblings: 0, percent: 0 },
    { siblings: 1, percent: siblingDiscount.twoPercent },
    { siblings: 2, percent: siblingDiscount.threeOrMorePercent },
  ];
  return ok<Schemas["FeePreview"]>({
    members: people.length,
    shares: (terms.siblingDiscount ? cases : cases.slice(0, 1)).map(({ siblings, percent }) => {
      const totalCents = terms.amountCents - Math.round((terms.amountCents * percent) / 100);
      const count = people.filter((person) => Math.min(siblingsOf(person), 2) === siblings).length;
      return { siblings, members: terms.siblingDiscount ? count : people.length, totalCents, instalments: split(totalCents, terms.dueDates) };
    }),
  });
};

const createFee: Operation = (request) => {
  const money = withAccount(request);
  const { id: asId, title, ...terms } = request.body as Schemas["NewFee"];
  const known = money.fees.find((fee) => fee.id === asId);
  if (known) return ok(known);
  checkTerms(terms);
  const people = reachedBy(terms);
  const made: Fee = {
    id: asId, title, amountCents: terms.amountCents, allSections: terms.allSections,
    sections: Object.values(FAKE_SECTIONS).filter(({ id: one }) => terms.sectionIds.includes(one)),
    roundName: FAKE_GROUP.round.name, instalments: split(terms.amountCents, terms.dueDates), siblingDiscount: terms.siblingDiscount,
    status: "active", members: people.length, askedCents: terms.amountCents * people.length, paidCents: 0, createdAt: now(),
  };
  money.fees.unshift(made);
  return ok(made);
};

const closeFee: Operation = (request) => {
  const money = moneyOf(request);
  const fee = money.fees.find((one) => one.id === request.id);
  if (!fee) throw new FakeProblem(404, "not-found");
  fee.status = "closed";
  if ((request.body as Schemas["FeeClosing"]).cancelUnpaid) {
    fee.askedCents = fee.paidCents;
    for (const detail of money.payments) if (detail.feeId === fee.id && isToPay(detail.payment)) move(detail, "cancelled");
  }
  return ok(fee);
};

// ---- Who has paid, and marking it by hand

const titled = ({ payment: { title } }: FakePayment, source: Source | undefined) => source?.title ?? title;

const boardOf = (request: FakeRequest): Schemas["PaymentBoard"] => {
  const money = moneyOf(request);
  const [of, sectionId, state, search] = ["sourceId", "sectionId", "state", "search"].map((name) => request.query.get(name));
  const asked = everyPayment(money).filter(({ payment }) => payment.status !== "cancelled" && payment.refund?.outcome !== "refunded");
  const sources = sourcesOf(money).filter(({ id: one }) => asked.some(({ source }) => source?.id === one));
  const source = sources.find((one) => one.id === of);
  if (of && !source) throw new FakeProblem(404, "not-found");
  const shown = asked.filter((one) => !source || one.source?.id === source.id);
  const people = new Map(shown.map(({ payment }) => [payment.member.id, payment.member]));
  const sum = (some: { amountCents: number }[]) => some.reduce((total_, { amountCents }) => total_ + amountCents, 0);
  const rows = [...people.values()].sort((a, b) => a.surnames.localeCompare(b.surnames) || a.name.localeCompare(b.name)).map((member): Schemas["BoardRow"] => {
    const own = shown.filter(({ payment }) => payment.member.id === member.id);
    const all = own.map((one): Schemas["BoardPayment"] => {
      const { payment } = one;
      return {
        id: payment.id, title: titled(one, one.source), position: payment.instalment?.position ?? 1, amountCents: payment.amountCents,
        status: payment.status as Schemas["BoardPayment"]["status"], overdue: payment.overdue, ...(payment.byHand ? { byHand: payment.byHand.method } : {}),
      };
    });
    const paidCents = sum(all.filter(({ status }) => status === "paid"));
    return { member, inGroup: member.id !== LEFT, askedCents: sum(all), paidCents, leftCents: sum(all) - paidCents, payments: all };
  });
  const first = new Map(shown.map(({ payment }) => [payment.instalment?.position ?? 1, payment.dueDate]));
  const matching = rows
    .filter(({ member }) => !sectionId || member.section?.id === sectionId)
    .filter(({ member }) => !search || plain(`${member.name} ${member.surnames}`).includes(plain(search)))
    .filter(({ payments: all, leftCents }) => (state === "overdue" ? all.some(({ overdue }) => overdue) : state === "left" ? leftCents > 0 : state === "paid" ? leftCents === 0 : true));
  return {
    sources, ...(source ? { source } : {}),
    parts: source ? [...first].sort(([a], [b]) => a - b).map(([position, dueDate]) => ({ position, dueDate })) : [],
    people: rows.length,
    askedCents: rows.reduce((all, one) => all + one.askedCents, 0),
    paidCents: rows.reduce((all, one) => all + one.paidCents, 0),
    rows: matching,
  };
};

const boardFile: Operation = (request) => {
  const lines = boardOf(request).rows.map(({ member, askedCents, paidCents }) => [`${member.name} ${member.surnames}`, member.section?.name ?? "", askedCents / 100, paidCents / 100].join(";"));
  return { bytes: new TextEncoder().encode(["Persona;Sección;Pedido;Pagado", ...lines].join("\r\n")), type: "text/csv" };
};

/** All of them or none. In `overtaken`, a colleague has just marked the first one. */
const markByHand: Operation = (request) => {
  const money = moneyOf(request);
  const { id: asId, paymentIds, method, receivedOn, note } = request.body as Schemas["PaymentsByHand"];
  const chosen = paymentIds.map((one) => everyPayment(money).find(({ payment }) => payment.id === one)).filter((one) => one !== undefined);
  if (!money.marks.some((one) => one.id === asId)) {
    if (receivedOn > today()) throw new FakeProblem(400, "invalid-request", { fields: ["receivedOn"] });
    if (request.scenario === "overtaken") throw new FakeProblem(409, "payments-not-open", { paymentIds: paymentIds.slice(0, 1) });
    const closed = chosen.filter(({ payment }) => !isToPay(payment)).map(({ payment }) => payment.id);
    if (closed.length > 0 || chosen.length < paymentIds.length) throw new FakeProblem(409, "payments-not-open", { paymentIds: closed });
    const { name, surnames } = FAKE_PEOPLE[request.persona];
    // One receipt for each person and thing, with all its parts.
    const receipts = new Map<string, { id: string; number: string }>();
    for (const detail of chosen) {
      const { payment } = detail;
      const key = `${payment.member.id}/${detail.source?.id ?? payment.id}`;
      if (!receipts.has(key)) {
        money.receipts += 1;
        receipts.set(key, { id: key, number: `${instant().getUTCFullYear()}/${String(money.receipts).padStart(4, "0")}` });
        const together = chosen.filter((other) => other.payment.member.id === payment.member.id && (other === detail || (detail.source && other.source?.id === detail.source.id)));
        money.marks.push({ id: asId, paymentIds: together.map((other) => other.payment.id), before: together.map((other) => other.payment.status) });
      }
      const { number } = receipts.get(key)!;
      move(detail, "paid");
      Object.assign(payment, { paidAt: now(), byHand: { method, receivedOn } });
      detail.verifiedCents = payment.amountCents;
      detail.receipt = { number, issuedAt: now() };
      detail.handRecords = [{ method, receivedOn, ...(note ? { note } : {}), name, surnames, recordedAt: now(), receiptNumber: number }, ...(detail.handRecords ?? [])];
    }
  }
  return ok<Schemas["RecordedPayments"]>({ payments: structuredClone(chosen.map(({ payment }) => payment)) });
};

const undo: Operation = (request) => {
  const money = moneyOf(request);
  const detail = detailOf(request);
  const mark = [...money.marks].reverse().find(({ paymentIds }) => paymentIds.includes(request.id));
  if (!mark) throw new FakeProblem(409, "payment-not-by-hand");
  if (detail.payment.status !== "paid") return told(detail);
  if (detail.payment.refund) throw new FakeProblem(409, "payment-has-refund");
  mark.paymentIds.forEach((one, n) => {
    const other = everyPayment(money).find(({ payment }) => payment.id === one)!;
    move(other, mark.before[n]!);
    other.payment.overdue = other.payment.dueDate < today();
    delete other.payment.paidAt;
    delete other.payment.byHand;
    delete other.receipt;
    delete other.verifiedCents;
    Object.assign(other.handRecords![0]!, { undoneAt: now(), undoneReason: (request.body as Schemas["PaymentUndo"]).reason });
  });
  return told(detail);
};

// ---- Income and expenses

const LAST_ROUND: Schemas["LedgerRound"] = { id: id("f6", 1), name: "2025–26" };

const ledger: Operation = (request) => {
  const money = moneyOf(request);
  const asked = request.query.get("roundId");
  const { round } = FAKE_GROUP;
  const rounds = [round, LAST_ROUND];
  const which = rounds.find(({ id: one }) => one === (asked ?? round.id));
  if (!which) throw new FakeProblem(404, "not-found");
  const isLast = which === LAST_ROUND;
  const paid = isLast ? [] : everyPayment(money).filter(({ payment }) => payment.status === "paid");
  const movements = isLast ? [{ id: id("f7", 90), kind: "income" as const, concept: "Rastrillo de primavera", amountCents: 41200, date: "2026-05-16", recordedAt: "2026-05-17T09:00:00Z" }] : money.movements;
  const counted: readonly Movement[] = movements.filter((one: Movement) => !one.voidedAt);
  const sum = (some: readonly { amountCents: number }[]) => some.reduce((all, { amountCents }) => all + amountCents, 0);
  const of = (source: Source | undefined): Schemas["LedgerSource"] => {
    const own = paid.filter((one) => one.source?.id === source?.id).map(({ payment }) => payment);
    const noted = (kind: Movement["kind"]) => sum(counted.filter((one) => one.kind === kind && source !== undefined && one.source?.id === source.id));
    const [paidCents, refundedCents] = [sum(own), sum(own.filter(({ refund }) => refund?.outcome === "refunded"))];
    const [otherIncomeCents, expenseCents] = [noted("income"), noted("expense")];
    return { ...(source ? { source } : {}), payments: own.length, paidCents, refundedCents, otherIncomeCents, expenseCents, resultCents: paidCents - refundedCents + otherIncomeCents - expenseCents };
  };
  const sources = [...sourcesOf(money), undefined].map(of).filter((one) => one.payments > 0 || one.expenseCents > 0 || one.otherIncomeCents > 0);
  const all = (key: "paidCents" | "refundedCents") => sources.reduce((so, one) => so + one[key], 0);
  const [income, expense] = (["income", "expense"] as const).map((kind) => sum(counted.filter((one) => one.kind === kind))) as [number, number];
  return ok<Schemas["Ledger"]>({
    round: { id: which.id, name: which.name }, rounds: rounds.map(({ id: one, name }) => ({ id: one, name })),
    familiesCents: all("paidCents"), otherIncomeCents: income, expenseCents: expense, refundedCents: all("refundedCents"),
    resultCents: all("paidCents") - all("refundedCents") + income - expense,
    sources, movements: structuredClone([...movements].sort((a, b) => b.date.localeCompare(a.date))),
  });
};

const recordMovement: Operation = (request) => {
  const money = moneyOf(request);
  const { sourceId: of, ...written } = request.body as Schemas["NewMovement"];
  const known = money.movements.find((one) => one.id === written.id);
  if (known) return ok(known);
  const source = sourcesOf(money).find((one) => one.id === of);
  if (of && !source) throw new FakeProblem(404, "not-found");
  const made: Movement = { ...written, ...(source ? { source } : {}), recordedAt: now() };
  money.movements.unshift(made);
  return ok(made);
};

const voidMovement: Operation = (request) => {
  const found = moneyOf(request).movements.find((one) => one.id === request.id);
  if (!found) throw new FakeProblem(404, "not-found");
  if (!found.voidedAt) Object.assign(found, { voidedAt: now(), voidReason: (request.body as Schemas["MovementVoiding"]).reason });
  return ok(found);
};

// ---- Plans

/** In `overtaken`, a colleague has just changed it. */
function openPlan(request: FakeRequest, version: number): Plan {
  const plan = moneyOf(request).plans.find((one) => one.id === request.id);
  if (!plan) throw new FakeProblem(404, "not-found");
  if (plan.status !== "proposed") throw new FakeProblem(409, "payment-plan-not-open");
  if (request.scenario === "overtaken" && plan.version === 1) change(plan, "Lo hablado con la familia", [{ id: plan.lines[0]!.id, amountCents: 0, dueDate: plan.lines[0]!.dueDate }]);
  if (plan.version !== version) throw new FakeProblem(409, "payment-plan-changed", { version: plan.version });
  return plan;
}

function change(plan: Plan, reason: string, lines: Schemas["PaymentPlanAdjustment"]["lines"]) {
  for (const { id: lineId, ...asIs } of lines) Object.assign(plan.lines.find((line) => line.id === lineId)!, asIs, { adjusted: true });
  Object.assign(plan, { adjustmentReason: reason, totalCents: total(plan.lines), version: plan.version + 1 });
}

const plans: Operation = (request) => ok<Schemas["PaymentPlans"]>({ plans: structuredClone(moneyOf(request).plans.filter(({ status }) => status === "proposed")) });

const adjustPlan: Operation = (request) => {
  const { version, reason, lines } = request.body as Schemas["PaymentPlanAdjustment"];
  const plan = openPlan(request, version);
  change(plan, reason, lines);
  return ok(plan);
};

const confirmPlan: Operation = (request) => {
  withAccount(request);
  const plan = openPlan(request, (request.body as { version: number }).version);
  plan.status = "confirmed";
  return ok(plan);
};

export const paymentOperations: Operations = {
  "GET /v1/kraal/payments-summary": summary,
  "GET /v1/kraal/payments": list,
  "POST /v1/kraal/payments": ask,
  "GET /v1/kraal/payment-members": members,
  "GET /v1/kraal/payments/{id}": one,
  "POST /v1/kraal/payments/{id}/verify": verify,
  "POST /v1/kraal/payments/{id}/reject": reject,
  "POST /v1/kraal/payments/{id}/cancel": cancel,
  "POST /v1/kraal/payments/{id}/refund": settleRefund,
  "GET /v1/kraal/payments/{id}/receipt": receipt,
  "GET /v1/kraal/payments/{id}/proofs/{id}/link": proofLink,
  "GET /v1/kraal/payment-board": (request) => ok(boardOf(request)),
  "GET /v1/kraal/payment-board/file": boardFile,
  "POST /v1/kraal/payments/by-hand": markByHand,
  "POST /v1/kraal/payments/{id}/undo": undo,
  "GET /v1/kraal/ledger": ledger,
  "POST /v1/kraal/ledger/movements": recordMovement,
  "POST /v1/kraal/ledger/movements/{id}/void": voidMovement,
  "GET /v1/kraal/fees": (request) => ok<Schemas["Fees"]>({ fees: moneyOf(request).fees }),
  "POST /v1/kraal/fees": createFee,
  "POST /v1/kraal/fees/preview": preview,
  "POST /v1/kraal/fees/{id}/close": closeFee,
  "GET /v1/kraal/payment-plans": plans,
  "PUT /v1/kraal/payment-plans/{id}": adjustPlan,
  "POST /v1/kraal/payment-plans/{id}/confirm": confirmPlan,
  "GET /v1/kraal/treasury-settings": settings,
  "PUT /v1/kraal/treasury-settings/accounts/{id}": changeAccount,
  "PUT /v1/kraal/treasury-settings/sibling-discount": changeDiscount,
};
