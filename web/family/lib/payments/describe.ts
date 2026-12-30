import { documentLanguage, type Locale, type MessageKey } from "@mikraal/common/i18n";
import type { IconName } from "@/components/ui";
import { dayOfMonth, todayIn, weekday } from "../activities/days";
import { price } from "../activities/describe";
import { dayMonth } from "../dates";
import type { FamilyPayment, PaymentDetail, PaymentProof, PaymentsOverview } from "./types";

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

/** «Nora · plazo 1 de 3». */
export const toPayDetail = (t: T, p: Pick<FamilyPayment, "member" | "instalment">) =>
  [whose(t, p), p.instalment && t("payments.part", { ...p.instalment })].filter(Boolean).join(" · ");

/** «Mario · enviado el 3 nov», «Nora · 14 oct». */
export const reviewDetail = (t: T, locale: Locale, p: FamilyPayment) =>
  [whose(t, p), p.sentAt && t("payments.sentOn", { date: dayMonth(locale, p.sentAt) })].filter(Boolean).join(" · ");
export const paidDetail = (t: T, locale: Locale, p: FamilyPayment) => [whose(t, p), p.paidAt && dayMonth(locale, p.paidAt)].filter(Boolean).join(" · ");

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

/** After sending one, the next that waits for a transfer. One that waits for another proof is not paid again. */
export const nextToPay = (o: PaymentsOverview | undefined, done: string) => o?.toPay.find((p) => p.id !== done && p.status === "pending");

// --- The payments of an activity (36) ---

export const ofActivity = (o: PaymentsOverview | undefined, activityId: string) => ({
  toPay: o?.toPay.filter((p) => p.activityId === activityId) ?? [],
  inReview: o?.inReview.filter((p) => p.activityId === activityId) ?? [],
});
export type ActivityPayments = ReturnType<typeof ofActivity>;

/** What the payment of one of them says, beside their place. Nothing if there is nothing to say. */
export function activityPaymentState(t: T, locale: Locale, { toPay, inReview }: ActivityPayments, memberId: string): { icon: IconName; text: string } | undefined {
  const due = toPay.find((p) => p.member.id === memberId);
  if (due) return { icon: "attention", text: due.status === "rejected" ? t("payments.anotherProof") : t("activity.toPay", { amount: price(locale, due.amountCents) }) };
  return inReview.some((p) => p.member.id === memberId) ? { icon: "clock", text: t("activity.payInReview") } : undefined;
}
