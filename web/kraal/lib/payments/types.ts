import type { Schemas } from "../api/client";

export type Payment = Schemas["KraalPayment"];
export type PaymentDetail = Schemas["KraalPaymentDetail"];
export type Proof = Schemas["KraalProof"];
export type PaymentStep = Schemas["PaymentStep"];
export type PaymentPage = Schemas["KraalPayments"];
export type PaymentsSummary = Schemas["PaymentsSummary"];
export type NewPayment = Schemas["NewPayment"];
export type PayingMember = Schemas["PayingMember"];
export type PayMethod = Schemas["PaidByHand"]["method"];
export type HandRecord = Schemas["HandRecord"];
export type PaymentsByHand = Schemas["PaymentsByHand"];
export type PaymentSource = Schemas["PaymentSource"];
export type PaymentBoard = Schemas["PaymentBoard"];
export type BoardRow = Schemas["BoardRow"];
export type BoardPart = Schemas["BoardPart"];
export type BoardPayment = Schemas["BoardPayment"];
export type Ledger = Schemas["Ledger"];
export type LedgerSource = Schemas["LedgerSource"];
export type Movement = Schemas["LedgerMovement"];
export type NewMovement = Schemas["NewMovement"];
export type RefundOutcome = Schemas["RefundSettlement"]["outcome"];
export type Fee = Schemas["Fee"];
export type FeeTerms = Schemas["FeeTerms"];
export type NewFee = Schemas["NewFee"];
export type FeePreview = Schemas["FeePreview"];
export type FeeShare = Schemas["FeeShare"];
export type PaymentPlan = Schemas["PaymentPlan"];
export type PlanLine = Schemas["PaymentPlanLine"];
export type PlanAdjustment = Schemas["PaymentPlanAdjustment"];
export type TreasurySettings = Schemas["GroupTreasurySettings"];
export type GroupAccount = Schemas["GroupAccount"];
export type SiblingDiscount = Schemas["SiblingDiscount"];

/** What the list can be narrowed down to. «overdue» and «refund-due» are not states: they are what waits for somebody. */
export const FILTERS = ["in-review", "overdue", "pending", "rejected", "paid", "refund-due", "cancelled"] as const;
export type PaymentFilter = (typeof FILTERS)[number];

export interface PaymentQuery {
  status?: PaymentFilter;
  search?: string;
  /** The last one that was read. */
  before?: string;
}

/** What is asked for and what came in, for whoever handles the group's money. The server decides who that is. */
export interface PaymentDesk {
  summary(signal: AbortSignal): Promise<PaymentsSummary>;
  list(query: PaymentQuery, signal: AbortSignal): Promise<PaymentPage>;
  one(id: string, signal: AbortSignal): Promise<PaymentDetail>;
  /** Whom something can be asked of: only names and sections. */
  members(signal: AbortSignal): Promise<PayingMember[]>;
  /** The id is the caller's: sending it again does not ask twice. */
  ask(payment: NewPayment): Promise<PaymentDetail>;
  /** `proofId` is the one that was looked at. */
  verify(id: string, proofId: string): Promise<PaymentDetail>;
  reject(id: string, proofId: string, familyMessage: string): Promise<PaymentDetail>;
  cancel(id: string): Promise<PaymentDetail>;
  settleRefund(id: string, outcome: RefundOutcome): Promise<PaymentDetail>;
  receipt(id: string): Promise<Blob>;
  /** Opening it is recorded. */
  openProof(id: string, proofId: string): Promise<Blob>;
}

export interface FeeDesk {
  list(signal: AbortSignal): Promise<Fee[]>;
  /** Saves nothing. */
  preview(terms: FeeTerms, signal: AbortSignal): Promise<FeePreview>;
  create(fee: NewFee): Promise<Fee>;
  close(id: string, cancelUnpaid: boolean): Promise<Fee>;
}

/** What whoever joins late has to pay, until the treasury says it is right. */
export interface PlanDesk {
  list(signal: AbortSignal): Promise<PaymentPlan[]>;
  adjust(id: string, adjustment: PlanAdjustment): Promise<PaymentPlan>;
  confirm(id: string, version: number): Promise<PaymentPlan>;
}

export interface TreasuryDesk {
  current(signal: AbortSignal): Promise<TreasurySettings>;
  changeAccount(id: string, account: { holder: string; iban: string }): Promise<TreasurySettings>;
  changeDiscount(discount: SiblingDiscount): Promise<TreasurySettings>;
}

export const BOARD_STATES = ["overdue", "left", "paid"] as const;
export type BoardState = (typeof BOARD_STATES)[number];
export interface BoardQuery {
  /** Only of one fee, activity or order form. */
  sourceId?: string;
  sectionId?: string;
  state?: BoardState;
  search?: string;
}

/** Who has paid what, person by person, and marking it by hand. */
export interface ControlDesk {
  board(query: BoardQuery, signal: AbortSignal): Promise<PaymentBoard>;
  /** The same rows, for a spreadsheet. Taking it is recorded. */
  file(query: BoardQuery): Promise<Blob>;
  /** All of them or none. The id is the caller's: sending it again marks nothing twice. */
  mark(payments: PaymentsByHand): Promise<void>;
  /** With it go back the others that share its receipt. */
  undo(paymentId: string, reason: string): Promise<PaymentDetail>;
}

/** What came in and what was spent. Nobody asks what there is in the bank. */
export interface LedgerDesk {
  /** Of the open round, unless another is asked for. */
  of(roundId: string | undefined, signal: AbortSignal): Promise<Ledger>;
  record(movement: NewMovement): Promise<void>;
  voidOne(id: string, reason: string): Promise<void>;
}
