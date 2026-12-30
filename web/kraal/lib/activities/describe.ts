import type { Status } from "@/components/StatusChip";
import type { Locale, Translate } from "../i18n";
import { clock, dayNumber, daysBetween, daysOf, longWeekday, shortDay, weekday } from "./days";
import type { Activity, ActivityDates, ManagesFor, Signup, SignupSummary } from "./types";

const capital = (text: string, locale: Locale) => text.charAt(0).toLocaleUpperCase(locale) + text.slice(1);
const list = (names: readonly string[], locale: Locale) => new Intl.ListFormat(locale, { type: "conjunction" }).format(names);

/** «Manada y Tropa», «todo el grupo» or, for a council, «solo el kraal». In the middle of a sentence. */
export function forWhom(t: Translate, { type, allSections, sections }: Pick<Activity, "type" | "allSections" | "sections">, locale: Locale) {
  if (type === "council") return t("activities.for.kraal");
  return allSections ? t("activities.for.group") : list(sections.map(({ name }) => name), locale);
}

/** «Todo el grupo»: the same, to start with. */
export const forWhomFirst = (t: Translate, activity: Pick<Activity, "type" | "allSections" | "sections">, locale: Locale) => capital(forWhom(t, activity, locale), locale);
/** «Salida, Manada y Tropa». */
export const kindOf = (t: Translate, activity: Pick<Activity, "type" | "allSections" | "sections">, locale: Locale) =>
  t("activities.kind", { type: t(`activities.type.${activity.type}`), sections: forWhom(t, activity, locale) });

/** «Sáb 14 a dom 15 nov», «Sáb 28 nov a mar 1 dic» or «Sáb 28 nov». */
export function spanOf(t: Translate, { startDate, endDate }: ActivityDates, locale: Locale) {
  const end = shortDay(endDate, locale);
  if (startDate === endDate) return capital(end, locale);
  const isSameMonth = startDate.slice(0, 7) === endDate.slice(0, 7);
  const start = isSameMonth ? `${weekday(startDate, locale)} ${dayNumber(startDate)}` : shortDay(startDate, locale);
  return capital(t("activities.span", { start, end }), locale);
}

/** Only with the times that are known: many meetings have no end written down. */
export function hoursOf(t: Translate, dates: ActivityDates, locale: Locale) {
  const { startTime, endTime } = dates;
  if (!startTime) return t("activities.hours.day");
  const start = clock(startTime);
  if (daysOf(dates) === 1) return endTime ? t("activities.hours.sameDay", { start, end: clock(endTime) }) : t("activities.hours.from", { start });
  const leaves = { day: longWeekday(dates.startDate, locale), start };
  if (!endTime) return t("activities.hours.leaves", leaves);
  return t("activities.hours.leavesAndReturns", { ...leaves, endDay: longWeekday(dates.endDate, locale), end: clock(endTime) });
}

/** «18 €», and with its cents only if it has them. */
export function money(t: Translate, cents: number, locale: Locale) {
  if (cents === 0) return t("activities.free");
  return new Intl.NumberFormat(locale, { style: "currency", currency: "EUR", minimumFractionDigits: cents % 100 === 0 ? 0 : 2 }).format(cents / 100);
}

/** Those with a place: also whoever the kraal signed up and whose family still has to sign. */
export const placed = ({ accepted, authorizationPending }: SignupSummary) => accepted + authorizationPending;
/** The places nobody else can take: the offered ones too, until their time runs out. */
export const taken = (summary: SignupSummary) => placed(summary) + summary.offered;

/** «28 de 40 plazas, 3 en espera», or «van 26» with no limit. In the middle of a sentence. */
export function howFull(t: Translate, summary: SignupSummary, places: number | undefined) {
  const going = places === undefined ? t("activities.taken.noLimit", { taken: placed(summary) }) : t("activities.taken.places", { taken: placed(summary), places });
  return summary.waiting > 0 ? t("activities.withLine", { taken: going, waiting: t("activities.waiting", { count: summary.waiting }) }) : going;
}

/** «Van 26»: the same, to start with. */
export const howFullFirst = (t: Translate, summary: SignupSummary, places: number | undefined, locale: Locale) => capital(howFull(t, summary, places), locale);

export const isOver = ({ dates }: Pick<Activity, "dates">, today: string) => dates.endDate < today;

/** Nothing of it can be changed any more. A draft whose day went by only needs another one. */
export const isClosed = ({ status, dates }: Pick<Activity, "status" | "dates">, today: string) => status === "cancelled" || (status === "published" && isOver({ dates }, today));

/** A place that waits for the coordination to say whose it is. By order of arrival, mikraal offers them by itself. */
export const hasPlaceToOffer = ({ signUp, signups }: Pick<Activity, "signUp" | "signups">) =>
  signUp?.waitlist === "coordination" && signups !== undefined && signups.waiting > 0 && (signups.freePlaces ?? 1) > 0;

/**
 * The one thing a list says of each activity, the most urgent. Only whoever manages it can do something about it: for the
 * rest, it waits. Of what is over there is nothing left to do.
 */
export function howItGoes(t: Translate, activity: Activity, today: string): Status | undefined {
  const { status, signUp, signups, canManage } = activity;
  if (status === "draft") return { kind: "neutral", label: t("activities.state.draft") };
  if (status === "cancelled") return { kind: "note", label: t("activities.state.cancelled") };
  if (!signUp || !signups || isOver(activity, today)) return undefined;
  const pending = canManage ? "action" : "neutral";
  if (hasPlaceToOffer(activity)) return { kind: pending, label: t("activities.state.placeToOffer") };
  if (signups.toSign > 0) return { kind: pending, label: signups.toSign === 1 ? t("activities.state.toSign.one") : t("activities.state.toSign.many", { count: signups.toSign }) };
  return placed(signups) > 0 ? { kind: "done", label: t("activities.state.signed") } : undefined;
}

/** «Faltan 9 días», «Es mañana» or, once it is over, «Ya ha pasado». */
export function countdown(t: Translate, { startDate, endDate }: ActivityDates, today: string) {
  if (endDate < today) return t("activities.countdown.over");
  const left = daysBetween(today, startDate);
  if (left < 0) return t("activities.countdown.started");
  if (left === 0) return t("activities.countdown.today");
  return left === 1 ? t("activities.countdown.tomorrow") : t("activities.countdown.days", { count: left });
}

type With<Statuses extends Signup["status"]> = Signup & { status: Statuses };
const isIn = <S extends Signup["status"]>(...statuses: S[]) => (signup: Signup): signup is With<S> => (statuses as string[]).includes(signup.status);
/** Whoever has a place, in the order of the server: first those who lack something. */
export const withPlace = (signups: readonly Signup[]) => signups.filter(isIn("accepted", "authorization-pending"));
/** The waiting list, with whoever has a place offered. */
export const inLine = (signups: readonly Signup[]) => signups.filter(isIn("waiting", "place-offered"));
export const lacksSignature = ({ authorization }: Pick<Signup, "authorization">) => authorization !== undefined && authorization !== "signed";

/** Whether somebody can prepare activities for anyone. */
export const prepares = ({ allSections, sections }: ManagesFor) => allSections || sections.length > 0;
