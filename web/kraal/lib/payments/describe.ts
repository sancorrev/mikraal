import type { Status } from "@/components/StatusChip";
import type { Locale, MessageKey, Translate } from "../i18n";
import { euros } from "../money";
import type { Fee, FeeShare, Payment, PaymentDetail, PaymentPlan, PaymentStep, Proof } from "./types";

/** «15 nov», and with its year if it is not this one: a round goes from one to the next. Days are the group's. */
export function dueDay(day: string, locale: Locale = "es-ES"): string {
  return new Intl.DateTimeFormat(locale, { day: "numeric", month: "short", timeZone: "UTC" }).format(new Date(day)).replaceAll(".", "");
}

export const nameOf = ({ name, surnames }: { name: string; surnames: string }) => `${name} ${surnames}`;

interface Titled {
  title: string;
  instalment?: { position: number; of: number };
}
/** «1 de 3», if it is one of several. */
export const partOf = (t: Translate, { instalment }: Titled) => (instalment && instalment.of > 1 ? t("payments.part", { position: instalment.position, of: instalment.of }) : undefined);
/** «Cuota de ronda, 1 de 3». */
export const titleOf = (t: Translate, one: Titled) => [one.title, partOf(t, one)].filter(Boolean).join(", ");

interface Asked extends Titled {
  amountCents: number;
  reference: string;
  together?: { amountCents: number; reference: string; payments: number };
}
/** What one transfer is of: with several parts in it, what has to be looked for is the whole. */
export const transferOf = (t: Translate, { together, ...one }: Asked) =>
  together
    ? { title: t("payments.together", { title: one.title, count: together.payments }), amountCents: together.amountCents, reference: together.reference }
    : { title: titleOf(t, one), amountCents: one.amountCents, reference: one.reference };

/** The money came in for something that is not going to happen, and nobody has said yet what was done with it. */
export const isRefundDue = ({ refund }: Pick<Payment, "refund">) => refund !== undefined && refund.outcome === undefined;
/** Nothing came from the family that is still unanswered: it can stop being asked for. */
export const isToPay = ({ status }: Pick<Payment, "status">) => status === "pending" || status === "rejected";

/** What waits for the treasury is warm; what waits for the family, grey. */
export function stateOf(t: Translate, payment: Pick<Payment, "status" | "overdue" | "refund">): Status {
  if (isRefundDue(payment)) return { kind: "action", label: t("payments.state.refund-due") };
  if (payment.overdue) return { kind: "action", label: t("payments.state.overdue") };
  switch (payment.status) {
    case "in-review":
      return { kind: "action", label: t("payments.state.in-review") };
    case "paid":
      return payment.refund?.outcome === "refunded" ? { kind: "note", label: t("payments.state.refunded") } : { kind: "done", label: t("payments.state.paid") };
    case "cancelled":
      return { kind: "note", label: t("payments.state.cancelled") };
    default:
      return { kind: "neutral", label: t(`payments.state.${payment.status}`) };
  }
}

/** The proof that waits for an answer. */
export const proofToReview = ({ proofs }: Pick<PaymentDetail, "proofs">): Proof | undefined => proofs.find(({ status }) => status === "sent");
export const acceptedProof = ({ proofs }: Pick<PaymentDetail, "proofs">): Proof | undefined => proofs.find(({ status }) => status === "accepted");

const STEPS: Readonly<Record<PaymentStep["to"], MessageKey>> = {
  pending: "payment.step.pending",
  "in-review": "payment.step.in-review",
  paid: "payment.step.paid",
  rejected: "payment.step.rejected",
  cancelled: "payment.step.cancelled",
};

export interface Happened {
  what: string;
  at: string;
}

/** What has happened to a payment, the last thing first. Without names: neither the family's nor the kraal's. */
export function historyOf(t: Translate, { steps, payment: { refund } }: PaymentDetail): Happened[] {
  const happened = steps.map(({ from, to, reason, at }) => ({
    what: reason ? t(`payment.reason.${reason}`) : t(from === "paid" ? "payment.step.reopened" : STEPS[to]),
    at,
  }));
  if (refund) {
    happened.push({ what: t(`payment.reason.${refund.reason}`), at: refund.since });
    if (refund.outcome && refund.settledAt) happened.push({ what: t(`payment.refund.${refund.outcome}`), at: refund.settledAt });
  }
  return happened.reverse();
}

const list = (names: readonly string[], locale: Locale) => new Intl.ListFormat(locale, { type: "conjunction" }).format(names);

/** «Manada y Tropa» or «Todo el grupo». */
export const whomOf = (t: Translate, { allSections, sections }: Pick<Fee, "allSections" | "sections">, locale: Locale) =>
  allSections ? t("fees.everybody") : list(sections.map(({ name }) => name), locale);
export const partsOf = (t: Translate, { length }: { length: number }) => (length === 1 ? t("fees.parts.one") : t("fees.parts.many", { count: length }));
export const feeState = (t: Translate, { status }: Pick<Fee, "status">): Status =>
  status === "active" ? { kind: "done", label: t("fees.state.active") } : { kind: "note", label: t("fees.state.closed") };
export const collected = (t: Translate, { paidCents, askedCents }: Pick<Fee, "paidCents" | "askedCents">, locale: Locale) =>
  t("fees.collected.of", { paid: euros(paidCents, locale), asked: euros(askedCents, locale) });
/** Never 100 while there is something left to come in. */
export const percentOf = ({ paidCents, askedCents }: Pick<Fee, "paidCents" | "askedCents">) => (askedCents === 0 ? 0 : Math.floor((paidCents / askedCents) * 100));

/** Each case of what a fee asks for: with one share, there is only one. */
export const shareName = (t: Translate, { siblings }: Pick<FeeShare, "siblings">, isOnly: boolean) =>
  isOnly ? t("fees.share.each") : t(`fees.share.${siblings === 0 ? "none" : siblings === 1 ? "two" : "three"}`);

export const siblingsOf = (t: Translate, { siblings }: Pick<PaymentPlan, "siblings">) =>
  siblings === 0 ? t("plans.siblings.none") : siblings === 1 ? t("plans.siblings.one") : t("plans.siblings.many", { count: siblings });

/** «ES91 2100 0418 …»: in fours, as it is read out loud and as banks write it. */
export const readableIban = (iban: string) => iban.replace(/\s/g, "").replace(/(.{4})(?=.)/g, "$1 ");
/** An account number whose check digits are right. The server looks at it again. */
export function isIban(written: string): boolean {
  const iban = written.replace(/[\s-]/g, "").toUpperCase();
  if (!/^[A-Z]{2}\d{2}[A-Z0-9]{11,30}$/.test(iban) || (iban.startsWith("ES") && iban.length !== 24)) return false;
  const digits = [...(iban.slice(4) + iban.slice(0, 4))].map((one) => parseInt(one, 36)).join("");
  return [...digits].reduce((rest, digit) => (rest * 10 + Number(digit)) % 97, 0) === 1;
}
