import type { Status } from "@/components/StatusChip";
import type { Locale, Translate } from "../i18n";
import { euros } from "../money";
import { dueDay, isToPay, nameOf, stateOf } from "./describe";
import type { BoardPart, BoardPayment, BoardRow, PayMethod } from "./types";

/** What the server takes at once. */
export const MOST_AT_ONCE = 500;
/** A person is named while there are this many; from there on, they are counted. */
const MOST_NAMES = 3;

/** «Pagado · en mano»: how it was paid only matters when it is not in the bank. */
export function boardState(t: Translate, payment: BoardPayment): Status {
  const state = stateOf(t, payment);
  return payment.byHand && payment.byHand !== "transfer" ? { ...state, detail: t(`control.by.${payment.byHand}`) } : state;
}

/** What can be marked by hand: a proof that waits gets its answer first. */
export const toMark = ({ payments }: Pick<BoardRow, "payments">) => payments.filter(isToPay);

/** How somebody goes with all of it: what asks for something comes before what waits. */
export function rowState(t: Translate, { payments }: Pick<BoardRow, "payments">): Status {
  const worst =
    payments.find(({ overdue }) => overdue) ?? payments.find(({ status }) => status === "in-review") ?? payments.find(({ status }) => status !== "paid") ?? payments[0];
  return worst ? stateOf(t, worst) : { kind: "note", label: t("control.notAsked") };
}

/** «2 de 3 pagados», or without the word where a header already says it. */
export const paidOf = (t: Translate, { payments }: Pick<BoardRow, "payments">, key: "control.paidOf" | "control.paidCount" = "control.paidOf") =>
  t(key, { paid: payments.filter(({ status }) => status === "paid").length, of: payments.length });

/** «Cuota de ronda, plazo 2», if there is more than one of the same. */
export function paymentTitle(t: Translate, { title, position }: BoardPayment, all: readonly BoardPayment[]) {
  const isInParts = all.some((other) => other.title === title && other.position > 1);
  return isInParts ? t("control.titlePart", { title, position }) : title;
}

export const partHeader = (t: Translate, { position, dueDate }: BoardPart, count: number, locale: Locale) =>
  count === 1 ? t("payments.dueOn", { date: dueDay(dueDate, locale) }) : t("control.part", { position, date: dueDay(dueDate, locale) });

/** «Vera Molina y Aitor Ruiz», or «Vera Molina y 7 más». */
export function peopleOf(t: Translate, rows: readonly Pick<BoardRow, "member">[], locale: Locale) {
  const names = rows.map(({ member }) => nameOf(member));
  const said = names.length > MOST_NAMES ? [...names.slice(0, MOST_NAMES - 1), t("control.andMore", { count: names.length - MOST_NAMES + 1 })] : names;
  return new Intl.ListFormat(locale, { type: "conjunction" }).format(said);
}

/** Something that can be marked at once: one part of several people, or all that they have left. */
export interface MarkChoice {
  id: string;
  label: string;
  paymentIds: readonly string[];
  cents: number;
}

const choice = (id: string, label: (amount: string) => string, payments: readonly BoardPayment[], locale: Locale): MarkChoice => {
  const cents = payments.reduce((sum, { amountCents }) => sum + amountCents, 0);
  return { id, label: label(euros(cents, locale)), paymentIds: payments.map(({ id: one }) => one), cents };
};

/** `parts` are the ones of what is being looked at; without them there is only «all that is left». */
export function markChoices(t: Translate, rows: readonly BoardRow[], parts: readonly BoardPart[], locale: Locale): MarkChoice[] {
  const left = rows.flatMap(toMark);
  if (left.length === 0) return [];
  const each = parts
    .map(({ position }) => ({ position, payments: left.filter((one) => one.position === position) }))
    .filter(({ payments }) => payments.length > 0)
    .map(({ position, payments }) =>
      choice(String(position), (amount) => (payments.length === 1 ? t("control.mark.part.one", { position, amount }) : t("control.mark.part.many", { position, amount, count: payments.length })), payments, locale),
    );
  const all = choice("all", (amount) => t("control.mark.all", { amount }), left, locale);
  return each.length > 1 ? [...each, all] : [all];
}

export const METHODS: readonly PayMethod[] = ["transfer", "cash", "other"];
