import { documentLanguage, type Locale, type MessageKey } from "@mikraal/common/i18n";
import type { IconName } from "@/components/ui";
import { dayOfMonth, todayIn, weekday } from "../activities/days";
import { price } from "../activities/describe";
import { dayMonth } from "../dates";
import { joinNames } from "../people";
import type { FamilyPayment, PaymentDetail, PaymentProof, PaymentsLeft, PaymentsOverview } from "./types";

type T = (key: MessageKey, values?: Record<string, string | number>) => string;

export const whose = (t: T, { member }: Pick<FamilyPayment, "member">) => (member.isMe ? t("home.you") : member.name);

/** Lilac, something is wrong and it waits for the family; grey, it is to be paid. */
export type PaymentTone = "asks" | "open";
export interface PaymentState {
  tone: PaymentTone;
  /** What is wrong, always in words too. */
  text?: MessageKey;
}
/** Another proof goes before being late: whoever already paid is not asked to hurry. */
export function toPayState(p: Pick<FamilyPayment, "status" | "overdue">): PaymentState {
  if (p.status === "rejected") return { tone: "asks", text: "payments.anotherProof" };
  return p.overdue ? { tone: "asks", text: "payments.overdue" } : { tone: "open" };
}

/** «plazo 2 de 3» or, in one transfer, «plazos 2 y 3 de 3». Nothing if it is not paid in parts. */
export function partOf(t: T, { instalment, together }: Pick<FamilyPayment, "instalment" | "together">) {
  if (!instalment) return undefined;
  if (!together) return t("payments.part", { ...instalment });
  const { position, of } = instalment;
  // Only the first one is known here. If they are not all until the last one, how many they are is what is true.
  if (position + together.payments - 1 !== of) return t("payments.partsCount", { count: together.payments });
  return position === 1 ? t("payments.partsAll", { count: of }) : t(together.payments === 2 ? "payments.partsTwo" : "payments.partsRange", { from: position, to: of, of });
}
/** What a payment moves: the whole transfer if it went with others. */
export const amountOf = ({ amountCents, together }: Pick<FamilyPayment, "amountCents" | "together">) => together?.amountCents ?? amountCents;

/** «Nora, plazo 1 de 3». */
export const toPayDetail = (t: T, p: Pick<FamilyPayment, "member" | "instalment" | "together">) => [whose(t, p), partOf(t, p)].filter(Boolean).join(", ");

/** «Mario, enviado el 3 nov», «Nora, 14 oct». */
export const reviewDetail = (t: T, locale: Locale, p: FamilyPayment) =>
  [toPayDetail(t, p), p.sentAt && t("payments.sentOn", { date: dayMonth(locale, p.sentAt) })].filter(Boolean).join(", ");
export const paidDetail = (t: T, locale: Locale, p: FamilyPayment) => [toPayDetail(t, p), p.paidAt && dayMonth(locale, p.paidAt)].filter(Boolean).join(", ");

// --- What is paid in parts ---

/** What the parts of one thing have in common: the server does not say which thing it is. */
const thingOf = (p: FamilyPayment) => [p.member.id, p.kind, p.title, p.activityId, p.instalment?.of].join("/");

/**
 * Each thing once, by the part that comes next. The others are not left out if something is wrong with them: late, or
 * waiting for another proof.
 */
export function owedNow(toPay: readonly FamilyPayment[]) {
  const seen = new Set<string>();
  return toPay.filter((p) => {
    if (!p.instalment) return true;
    const thing = thingOf(p);
    // The same part twice is of two things with the same name.
    const again = `${thing}#${p.instalment.position}`;
    const isNext = !seen.has(thing) || seen.has(again);
    seen.add(thing).add(again);
    return isNext || toPayState(p).tone === "asks";
  });
}
export const sumOf = (payments: readonly Pick<FamilyPayment, "amountCents">[]) => payments.reduce((sum, p) => sum + p.amountCents, 0);

/** One transfer, one row: the payment that carries its receipt. */
export const onePerTransfer = (payments: readonly FamilyPayment[]) => payments.filter((p) => !p.together || p.together.paymentId === p.id);

/** The two things that can be done with what is left, and what each one means. Nothing if there is only this one to pay. */
export function waysToPay(t: T, locale: Locale, { payment, remaining }: PaymentDetail) {
  if (!remaining || remaining.paymentId !== payment.id) return undefined;
  const [, ...others] = remaining.payments;
  const none = payment.instalment?.position === 1 && payment.instalment.of === remaining.payments.length;
  const last = dayOnly(locale, others.at(-1)!.dueDate);
  return {
    next: {
      title: t(none ? "payment.firstPart" : "payment.thisPart"),
      detail: others.length === 1 ? t("payment.oneMore", { amount: price(locale, others[0]!.amountCents), date: last }) : t("payment.moreLeft", { count: others.length, date: last }),
      cents: payment.amountCents,
    },
    all: {
      title: t(none ? "payment.allAtOnce" : "payment.allLeft"),
      detail: none ? t("payment.allParts", { count: remaining.payments.length }) : t("payment.theseParts", { parts: joinNames(locale, positionsOf(remaining)) }),
      cents: remaining.amountCents,
    },
  };
}
const positionsOf = ({ payments }: PaymentsLeft) => payments.map((p) => String(p.instalment?.position ?? "")).filter(Boolean);

/** Whose it is and what of it goes in the transfer: «Lucía, plazo 2 de 3», «Lucía, plazos 2 y 3 de 3». */
export const goesInTransfer = (t: T, { payment, remaining }: PaymentDetail, all: boolean) =>
  toPayDetail(t, all && remaining ? { ...payment, together: { ...remaining, payments: remaining.payments.length } } : payment);

/** What there is to pay, by its last day, in the server's order. */
export function byDueDate(payments: readonly FamilyPayment[]) {
  const days: { day: string; payments: FamilyPayment[] }[] = [];
  for (const p of payments) {
    const last = days.at(-1);
    if (last?.day === p.dueDate) last.payments.push(p);
    else days.push({ day: p.dueDate, payments: [p] });
  }
  return days;
}
/** «nov». */
export const shortMonth = (locale: Locale, day: string) => dayMonth(locale, day).split("\u00a0").at(-1)!;

export const isEmpty = (o: PaymentsOverview) => o.toPay.length === 0 && o.inReview.length === 0 && o.history.every((r) => r.payments.length === 0);

/** «domingo 15 de noviembre». A moment is told by the clock of the phone. */
export function fullDay(locale: Locale, value: string) {
  const day = value.length === 10 ? value : todayIn(undefined, new Date(value));
  return `${weekday(locale, day)} ${dayOfMonth(locale, day)}`;
}
/** «14 de octubre». */
export const dayOnly = (locale: Locale, value: string) => dayOfMonth(locale, value.length === 10 ? value : todayIn(undefined, new Date(value)));

/** «ES91 2100 0418 4502 0005 1332», to be read. It is copied without spaces. */
export const readableIban = (iban: string) => iban.replace(/(.{4})(?=.)/g, "$1 ").replace(" ", "\u00a0");
/** «54,00», as a bank's form takes it. */
export const plainAmount = (locale: Locale, cents: number) =>
  new Intl.NumberFormat(documentLanguage(locale), { minimumFractionDigits: 2, maximumFractionDigits: 2, useGrouping: false }).format(cents / 100);

const latest = (proofs: readonly PaymentProof[], status: PaymentProof["status"]) =>
  proofs.filter((p) => p.status === status).sort((x, y) => y.sentAt.localeCompare(x.sentAt))[0];
export const sentProof = (d: PaymentDetail) => latest(d.proofs, "sent");
export const rejectedProof = (d: PaymentDetail) => latest(d.proofs, "rejected");

/** Where the amount comes from: what it is and, if there is one, the discount. */
export function breakdown(t: T, locale: Locale, { payment, baseCents, siblingDiscountCents }: PaymentDetail): [string, string][] {
  const what = payment.instalment ? t("payment.part", { ...payment.instalment }) : payment.title;
  return [[what, price(locale, baseCents)], ...(siblingDiscountCents > 0 ? [[t("payment.siblings"), price(locale, -siblingDiscountCents).replace("-", "−")] as [string, string]] : [])];
}

/** Where the amount of all that is left comes from: its parts. */
export const breakdownOfAll = (t: T, locale: Locale, { payments }: PaymentsLeft): [string, string][] =>
  payments.map((p, i) => [p.instalment ? t("payment.part", { ...p.instalment }) : t("payment.partNumber", { position: i + 1 }), price(locale, p.amountCents)]);

/** After sending one, the next thing that waits for a transfer: not the next part of the same one, nor one that waits for another proof. */
export const nextToPay = (o: PaymentsOverview | undefined, done: FamilyPayment) =>
  owedNow(o?.toPay ?? []).find((p) => p.id !== done.id && p.status === "pending" && !(p.instalment && thingOf(p) === thingOf(done)));

// --- The payments of an activity (36) ---

export const ofActivity = (o: PaymentsOverview | undefined, activityId: string) => ({
  /** Every part of it. */
  toPay: o?.toPay.filter((p) => p.activityId === activityId) ?? [],
  inReview: o?.inReview.filter((p) => p.activityId === activityId) ?? [],
});
export type ActivityPayments = ReturnType<typeof ofActivity>;

/** What the payment of one of them says, beside their place. Nothing if there is nothing to say. */
export function activityPaymentState(t: T, locale: Locale, { toPay, inReview }: ActivityPayments, memberId: string): { icon: IconName; text: string } | undefined {
  const due = toPay.filter((p) => p.member.id === memberId);
  if (due.length > 0) return { icon: "attention", text: due.some((p) => p.status === "rejected") ? t("payments.anotherProof") : t("activity.toPay", { amount: price(locale, sumOf(due)) }) };
  return inReview.some((p) => p.member.id === memberId) ? { icon: "clock", text: t("activity.payInReview") } : undefined;
}
