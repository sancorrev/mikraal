import type { FileUpload } from "../documents/types";

/** As FamilyPaymentsOverview, FamilyPaymentDetail and the rest of package 13 in contracts/generated/family.yaml. Amounts in cents of euro. */
export type PaymentStatus = "pending" | "in-review" | "paid" | "rejected";

export interface PaymentMember {
  id: string;
  name: string;
  /** The account's own record. */
  isMe: boolean;
}

export interface FamilyPayment {
  id: string;
  member: PaymentMember;
  kind: "fee" | "activity" | "individual" | "order";
  title: string;
  /** Which one of how many. */
  instalment?: { position: number; of: number };
  amountCents: number;
  dueDate: string;
  status: PaymentStatus;
  /** It is to be paid and its day passed. */
  overdue: boolean;
  sentAt?: string;
  paidAt?: string;
  activityId?: string;
  /** Where it was ordered, if it is of an order. */
  orderFormId?: string;
  together?: PaidTogether;
}

/** Sent, or paid, in one transfer with other parts: the same in all of them. */
export interface PaidTogether {
  /** The one that carries the reference and the receipt. */
  paymentId: string;
  reference: string;
  /** Of the whole transfer. */
  amountCents: number;
  /** How many. */
  payments: number;
}

/** What is left of something that is paid in parts, to pay all of it in one transfer. */
export interface PaymentsLeft {
  /** The first of them, where the proof is started. */
  paymentId: string;
  reference: string;
  amountCents: number;
  /** Two or more, the soonest first. */
  payments: { id: string; instalment?: { position: number; of: number }; amountCents: number; dueDate: string }[];
}

export interface PaymentRound {
  id: string;
  name: string;
  payments: FamilyPayment[];
}

export interface PaymentsOverview {
  toPayCents: number;
  /** The soonest first. */
  toPay: FamilyPayment[];
  inReview: FamilyPayment[];
  /** What is paid, by round, the newest first. */
  history: PaymentRound[];
}

export interface PaymentAccount {
  id: string;
  holder: string;
  /** Without spaces. */
  iban: string;
  since: string;
  /** It is not the one this family knew, and this account has not said yet that it saw it. */
  changed: boolean;
}

export interface PaymentProof {
  id: string;
  status: "sent" | "accepted" | "rejected";
  sentAt: string;
  /** Only then it can be opened. */
  sentByMe: boolean;
  /** Why another one is needed, as the treasury wrote it. */
  familyMessage?: string;
}

export interface PaymentDetail {
  payment: FamilyPayment;
  /** What to write in the transfer, exactly. */
  reference: string;
  baseCents: number;
  siblingDiscountCents: number;
  /** Only while there is something to pay, and if the group has said where. */
  account?: PaymentAccount;
  proofs: PaymentProof[];
  receipt?: { number: string; issuedAt: string };
  canSend: boolean;
  /** Without it, there is nothing else to pay with this one. */
  remaining?: PaymentsLeft;
}

export interface NewProofFile {
  /** UUIDv7 made by the app: the same one when trying again. */
  id: string;
  mimeType: string;
  size: number;
  name: string;
  /** To pay all that is left at once: the other payments. */
  alsoPays?: string[];
}

/** Errors are `ApiError`: offline, server, missing-right, not-found, payment-not-open, payments-left-changed, group-account-missing and those of a file. */
export interface Payments {
  /** Everybody's, or one person's. */
  overview(memberId?: string): Promise<PaymentsOverview>;
  view(id: string): Promise<PaymentDetail>;
  startProof(id: string, file: NewProofFile): Promise<FileUpload>;
  sendProof(id: string, proofId: string): Promise<PaymentDetail>;
  /** An address to open the proof that this account sent, for a few minutes. */
  proofLink(id: string, proofId: string): Promise<{ url: string; expiresAt: string }>;
  receipt(id: string): Promise<Blob>;
  acknowledgeAccount(accountId: string): Promise<void>;
}
