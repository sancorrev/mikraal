import type { FileUpload } from "../../documents/types";
import type { HomeInReview, HomePendingItem } from "../../home/types";
import type { FamilyPayment, PaymentDetail, PaymentsOverview } from "../../payments/types";
import { Problem } from "../server";
import { samplePdf } from "./pdf";
import { activeChildren, personWith, worldOf } from "./state";
import type { FakeActivity, FakePayment, World } from "./worlds";

const TYPES = ["application/pdf", "image/jpeg", "image/png"];
const MAX_BYTES = 10_000_000;
const isText = (v: unknown): v is string => typeof v === "string" && v.length > 0;
const toPay = (p: FakePayment) => p.status === "pending" || p.status === "rejected";

/** Whom this account pays for, in the active group. */
export function payers(w: World) {
  const own = w.activeGroupId && w.holder?.groupId === w.activeGroupId ? [w.holder] : [];
  return [...own, ...activeChildren(w)].filter((c) => c.myRights.includes("pay"));
}

function paymentOf(w: World, p: FakePayment): FamilyPayment {
  const { id, memberId, kind, title, instalment, amountCents, dueDate, status, paidAt, activityId, orderFormId, together } = p;
  const last = p.proofs.at(-1);
  return {
    id, member: { id: memberId, name: personWith(w, memberId).name, isMe: w.holder?.id === memberId }, kind, title, amountCents, dueDate, status,
    overdue: toPay(p) && dueDate < w.today, ...(instalment ? { instalment } : {}), ...(activityId ? { activityId } : {}), ...(orderFormId ? { orderFormId } : {}), ...(together ? { together } : {}), ...(paidAt ? { paidAt } : {}),
    ...(status === "in-review" && last ? { sentAt: last.sentAt } : {}),
  };
}

const bySoonest = (x: FamilyPayment, y: FamilyPayment) => x.dueDate.localeCompare(y.dueDate) || x.title.localeCompare(y.title) || y.member.name.localeCompare(x.member.name);

/** listMyPayments */
export function overview(sessionId: string | undefined, memberId?: string): PaymentsOverview {
  const w = worldOf(sessionId);
  if (!w.activeGroupId) throw new Problem(409, "no-active-group");
  if (memberId) personWith(w, memberId, "pay");
  const people = payers(w).filter((c) => !memberId || c.id === memberId).map((c) => c.id);
  const mine = w.payments.filter((p) => people.includes(p.memberId));
  const of = (test: (p: FakePayment) => boolean) => mine.filter(test).map((p) => paymentOf(w, p));
  const rounds = [...new Map(mine.filter((p) => p.status === "paid").map((p) => [p.round.id, p.round])).values()].sort((x, y) => y.name.localeCompare(x.name));
  const owed = of(toPay).sort(bySoonest);
  return {
    toPayCents: owed.reduce((sum, p) => sum + p.amountCents, 0),
    toPay: owed,
    inReview: of((p) => p.status === "in-review"),
    history: rounds.map((r) => ({ ...r, payments: of((p) => p.status === "paid" && p.round.id === r.id) })),
  };
}

function found(sessionId: string | undefined, id: string) {
  const w = worldOf(sessionId);
  const p = w.payments.find((x) => x.id === id);
  if (!p) throw new Problem(404, "not-found");
  personWith(w, p.memberId, "pay");
  return { w, p };
}

/** The parts still to be paid of what this one is a part of, the soonest first. */
const partsLeft = (w: World, p: FakePayment) =>
  w.payments.filter((x) => p.instalment && x.instalment && toPay(x) && x.memberId === p.memberId && x.title === p.title && x.kind === p.kind).sort((x, y) => x.dueDate.localeCompare(y.dueDate));
const sum = (parts: FakePayment[]) => parts.reduce((total, x) => total + x.amountCents, 0);

/** viewMyPayment */
export function view(sessionId: string | undefined, id: string): PaymentDetail {
  const { w, p } = found(sessionId, id);
  const { reference, baseCents, siblingDiscountCents, proofs, receipt } = p;
  const left = partsLeft(w, p);
  return {
    payment: paymentOf(w, p), reference, baseCents, siblingDiscountCents, proofs, ...(receipt ? { receipt } : {}),
    ...(toPay(p) && w.groupAccount ? { account: w.groupAccount } : {}), canSend: toPay(p) && Boolean(w.groupAccount),
    ...(toPay(p) && w.groupAccount && left.length > 1
      ? { remaining: { paymentId: left[0]!.id, reference: left[0]!.reference, amountCents: sum(left), payments: left.map((x) => ({ id: x.id, instalment: x.instalment, amountCents: x.amountCents, dueDate: x.dueDate })) } }
      : {}),
  };
}

function checkOpen(w: World, p: FakePayment) {
  if (!toPay(p)) throw new Problem(409, "payment-not-open");
  if (!w.groupAccount) throw new Problem(409, "group-account-missing");
}

function checkAllLeft(w: World, p: FakePayment, others: string[]) {
  const [first, ...rest] = partsLeft(w, p).map((x) => x.id);
  if (first !== p.id || rest.length !== others.length || !rest.every((x) => others.includes(x))) throw new Problem(409, "payments-left-changed");
}

/** startPaymentProof */
export function startProof(sessionId: string | undefined, id: string, body: Record<string, unknown>, origin: string): FileUpload {
  const { w, p } = found(sessionId, id);
  const { id: proofId, mimeType, size, alsoPays = [] } = body;
  if (!isText(proofId) || !isText(mimeType) || typeof size !== "number") throw new Problem(400, "invalid-data");
  checkOpen(w, p);
  const others = alsoPays as string[];
  if (others.length > 0) checkAllLeft(w, p, others);
  if (!TYPES.includes(mimeType)) throw new Problem(415, "file-type-not-allowed");
  if (size > MAX_BYTES) throw new Problem(413, "file-too-large");
  w.proofUploads.set(proofId, { paymentId: id, alsoPays: others, size, stored: false });
  return { id: proofId, uploadUrl: `${origin}/fake/storage/${proofId}`, method: "PUT", headers: { "Content-Type": mimeType }, expiresAt: new Date(Date.now() + 600_000).toISOString() };
}

/** sendPaymentProof */
export function sendProof(sessionId: string | undefined, id: string, proofId: string): PaymentDetail {
  const { w, p } = found(sessionId, id);
  if (!p.proofs.some((x) => x.id === proofId)) {
    checkOpen(w, p);
    const upload = w.proofUploads.get(proofId);
    if (upload?.paymentId !== id) throw new Problem(404, "not-found");
    if (!upload.stored) throw new Problem(409, "file-not-uploaded");
    if (upload.alsoPays.length > 0) {
      checkAllLeft(w, p, upload.alsoPays);
      const all = [p, ...w.payments.filter((x) => upload.alsoPays.includes(x.id))];
      const together = { paymentId: p.id, reference: p.reference, amountCents: sum(all), payments: all.length };
      for (const x of all) Object.assign(x, { status: "in-review", together });
    }
    const proof: FakePayment["proofs"][number] = { id: proofId, status: "sent", sentAt: `${w.today}T18:30:00Z`, sentByMe: true };
    // The same one is in all that it pays.
    for (const x of [p, ...w.payments.filter((o) => upload.alsoPays.includes(o.id))]) x.proofs.push(proof);
    p.status = "in-review";
  }
  return view(sessionId, id);
}

/** paymentProofLink. Somebody else's answers as if it did not exist: it has the details of their bank. */
export function proofLink(sessionId: string | undefined, id: string, proofId: string, origin: string) {
  const { p } = found(sessionId, id);
  if (!p.proofs.some((x) => x.id === proofId && x.sentByMe)) throw new Problem(404, "not-found");
  return { url: `${origin}/fake/v1/files/content`, expiresAt: new Date(Date.now() + 300_000).toISOString() };
}

/** paymentReceipt */
export function receipt(sessionId: string | undefined, id: string) {
  const { p } = found(sessionId, id);
  if (!p.receipt) throw new Problem(404, "not-found");
  return samplePdf();
}

/** acknowledgeGroupAccount */
export function acknowledge(sessionId: string | undefined, accountId: string) {
  const w = worldOf(sessionId);
  if (w.groupAccount?.id !== accountId) throw new Problem(404, "not-found");
  w.groupAccount = { ...w.groupAccount, changed: false };
}

export function paymentsForHome(sessionId: string | undefined, memberId?: string): { pending: HomePendingItem[]; inReview: HomeInReview[] } {
  const w = worldOf(sessionId);
  if (!w.activeGroupId || (memberId && !payers(w).some((c) => c.id === memberId))) return { pending: [], inReview: [] };
  const { toPay: owed, inReview } = overview(sessionId, memberId);
  const common = (p: FamilyPayment) => ({
    members: [p.member], reference: { id: p.id, name: p.title }, target: { screen: "payment", memberIds: [p.member.id], referenceId: p.id, forMe: p.member.isMe },
  });
  return {
    pending: owed.map((p) => ({
      ...common(p), kind: p.status === "rejected" ? "payment-rejected" : "payment-to-send", deadline: p.dueDate, overdue: p.overdue, mandatory: true, since: "2026-11-01T09:00:00Z",
    })),
    inReview: inReview.map((p) => ({ ...common(p), kind: "payment-in-review", since: p.sentAt! })),
  };
}

let made = 0;
/** A new payment to be made, with its reference. */
export function ask(w: World, p: Pick<FakePayment, "memberId" | "kind" | "title" | "amountCents" | "dueDate"> & Partial<FakePayment>, prefix: string) {
  const n = String(++made).padStart(3, "0");
  const asked: FakePayment = {
    id: `0193f1a0-0000-7000-b000-000000000${n}`, baseCents: p.amountCents, siblingDiscountCents: 0, reference: `${prefix}-${n}`, status: "pending", proofs: [],
    round: { id: "0193f1a0-0000-7000-a000-000000000821", name: "2026–27" }, ...p,
  };
  w.payments.push(asked);
  return asked;
}
/** Whoever gets a place in something with a price has a payment. In the real one it comes a moment later, by an event. */
export function askToPay(w: World, a: FakeActivity, memberId: string) {
  const { priceCents = 0, until } = a.signUp ?? {};
  if (priceCents === 0) return;
  // As the server: signed after the last day to sign up, when it starts.
  const parts = a.signUp?.instalments ?? [{ amountCents: priceCents, dueDate: until && until >= w.today ? until : a.dates.startDate }];
  parts.forEach((part, i) => ask(w, { memberId, kind: "activity", activityId: a.id, title: a.title, ...part, ...(parts.length > 1 ? { instalment: { position: i + 1, of: parts.length } } : {}) }, "ACT26-7QK"));
}
/** Leaving it, nothing is owed for it. */
export function stopAsking(w: World, activityId: string, memberId: string) {
  w.payments = w.payments.filter((p) => !(p.activityId === activityId && p.memberId === memberId && toPay(p)));
}

const sentWith = (w: World, p: FakePayment) => (p.together ? w.payments.filter((x) => x.together?.paymentId === p.together!.paymentId) : [p]);

/** What the treasury does meanwhile, or the other person of the family. */
export function paymentMeanwhile(sessionId: string | undefined, said: { id?: unknown; reject?: unknown; verify?: unknown; sentByOther?: unknown }) {
  const { w, p } = found(sessionId, String(said.id));
  const now = `${w.today}T19:00:00Z`;
  const last = p.proofs.at(-1);
  if (said.sentByOther) {
    p.proofs.push({ id: "0193f1a0-0000-7000-a000-000000000849", status: "sent", sentAt: now, sentByMe: false });
    p.status = "in-review";
  }
  if (typeof said.reject === "string" && last) {
    Object.assign(last, { status: "rejected", familyMessage: said.reject });
    for (const x of sentWith(w, p)) Object.assign(x, { status: x === p ? "rejected" : "pending", together: undefined });
  }
  if (said.verify) {
    if (last) last.status = "accepted";
    for (const x of sentWith(w, p)) Object.assign(x, { status: "paid", paidAt: now, receipt: { number: "2026-0099", issuedAt: now } });
  }
}
