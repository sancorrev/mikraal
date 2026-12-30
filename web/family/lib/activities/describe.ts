import { documentLanguage, type Locale, type MessageKey } from "@mikraal/common/i18n";
import type { IconName } from "@/components/ui";
import { dayMonth, weekdayDate } from "../dates";
import { audience } from "../notices/describe";
import { capital } from "../health/describe";
import { joinNames } from "../people";
import { isLong, shortTime } from "./days";
import { activityPlace, answerPlace } from "./places";
import type { ActivityMember, CalendarActivity, CalendarMember, FamilyActivity, SignupAuthorization, SignupStatus } from "./types";

type T = (key: MessageKey, values?: Record<string, string | number>) => string;
type Person = Pick<CalendarMember, "name" | "isMe">;

/** One person, several, the account's own record, or it with others: each has its own sentence in the catalogue. */
export interface Sentences {
  one: MessageKey;
  many: MessageKey;
  me: MessageKey;
  meToo: MessageKey;
}
/** «Nora y Mario». The account's own record is «tú», and goes first. */
export const namesOf = (t: T, locale: Locale, people: readonly Person[]) =>
  joinNames(locale, [...people.filter((p) => p.isMe).map(() => t("activity.you")), ...people.filter((p) => !p.isMe).map((p) => p.name)]);
export function sentence(t: T, locale: Locale, { one, many, me, meToo }: Sentences, people: readonly Person[]) {
  const mine = people.some((p) => p.isMe);
  const key = mine ? (people.length > 1 ? meToo : me) : people.length > 1 ? many : one;
  // They all start with who it is about, or with a word that already has its capital.
  return capital(t(key, { names: namesOf(t, locale, people), others: joinNames(locale, people.filter((p) => !p.isMe).map((p) => p.name)) }), locale);
}

export type Asks = "offered" | "to-sign" | "to-sign-again";
/** What waits for the family's answer, if this account is the one that can give it. */
export function asks(m: { canSignUp: boolean; status?: SignupStatus; authorization?: SignupAuthorization }): Asks | undefined {
  if (!m.canSignUp) return undefined;
  if (m.status === "place-offered") return "offered";
  if (m.status === "authorization-pending") return "to-sign";
  return m.status === "accepted" && m.authorization === "to-sign-again" ? "to-sign-again" : undefined;
}
/** An offer runs out; then what somebody has to sign to go, and then what is signed again. */
export const ASKS: readonly Asks[] = ["offered", "to-sign", "to-sign-again"];

const LIVE: readonly SignupStatus[] = ["accepted", "waiting", "place-offered", "authorization-pending"];
export const isLive = (status?: SignupStatus) => Boolean(status && LIVE.includes(status));
export const asksOf = (m: ActivityMember) => asks({ canSignUp: m.canSignUp, status: m.signup?.status, authorization: m.signup?.authorization });

/** Those who can still be signed up by this account. */
export const candidates = (a: Pick<FamilyActivity, "signUp" | "members">) => (a.signUp?.open ? a.members.filter((m) => m.called && m.canSignUp && !isLive(m.signup?.status)) : []);

// --- In the calendar (35) ---

/** Lilac, it waits for your answer; grey, you can answer or have a place; without background, only to know. */
export type Tone = "asks" | "open" | "plain";
export interface CalendarState {
  tone: Tone;
  icon?: IconName;
  text?: string;
}

const PLACE: Sentences = { one: "calendar.place", many: "calendar.places", me: "calendar.placeMe", meToo: "calendar.placesMe" };
const WAITS: Sentences = { one: "calendar.waits", many: "calendar.waits", me: "calendar.waitsMe", meToo: "calendar.waits" };
const OFFER: Sentences = { one: "calendar.offer", many: "calendar.offers", me: "calendar.offerMe", meToo: "calendar.offersMe" };

export function calendarState(t: T, locale: Locale, a: CalendarActivity): CalendarState {
  if (a.status === "cancelled") return { tone: "plain", icon: "ban", text: t("activity.cancelled") };
  const asked = (what: Asks) => a.members.filter((m) => asks({ canSignUp: m.canSignUp, status: m.signupStatus, authorization: m.authorization }) === what);
  const offered = asked("offered");
  if (offered.length > 0) return { tone: "asks", icon: "attention", text: sentence(t, locale, OFFER, offered) };
  if (asked("to-sign").length > 0) return { tone: "asks", icon: "attention", text: t("activity.toSign") };
  if (asked("to-sign-again").length > 0) return { tone: "asks", icon: "attention", text: t("activity.toSignAgain") };
  const going = a.members.filter((m) => m.signupStatus === "accepted");
  if (going.length > 0) return { tone: "open", icon: "check", text: sentence(t, locale, PLACE, going) };
  const waiting = a.members.filter((m) => m.signupStatus === "waiting");
  if (waiting.length > 0) return { tone: "open", icon: "clock", text: sentence(t, locale, WAITS, waiting) };
  if (a.signUp?.open && a.members.some((m) => m.canSignUp && !isLive(m.signupStatus))) {
    return { tone: "open", icon: "attention", text: a.signUp.until ? t("calendar.until", { date: dayMonth(locale, a.signUp.until) }) : t("calendar.open") };
  }
  return { tone: "plain" };
}

/** In the home, a cancelled one is only said to whoever was going, and everybody was going to one without sign-ups. */
export const isForHome = (a: Pick<CalendarActivity, "status" | "takesSignups" | "members">) =>
  a.status !== "cancelled" || !a.takesSignups || a.members.some((m) => m.signupStatus === "cancelled");

/** «Mario · 11:00 a 13:00», «Manada y Tropa · 2 días», «Todo el grupo · 18:30». `inMonth`, «Hasta el dom 15». */
export function calendarDetail(t: T, locale: Locale, a: CalendarActivity, inMonth = false) {
  // With a single section, whose it is says more than its name.
  const who = !a.allSections && a.sections.length === 1 && a.members.length > 0
    ? joinNames(locale, a.members.map((m) => (m.isMe ? t("home.you") : m.name)))
    : audience(t, locale, a);
  const when = a.status === "cancelled" ? "" : inMonth && isLong(a.dates) ? t("calendar.lasts", { date: weekdayDate(locale, a.dates.endDate) }) : shortTime(t, a.dates);
  return [who, when].filter(Boolean).join(" · ");
}

/** What waits for an answer opens where it is given. */
export const calendarPlace = (a: CalendarActivity, state: CalendarState) => (state.tone === "asks" ? answerPlace(a.id) : activityPlace(a.id));

// --- An activity (36) ---

/** «Salida de Manada y Tropa», «Tropa» or «Todo el grupo». */
export function kindAndWho(t: T, locale: Locale, a: Pick<FamilyActivity, "type" | "allSections" | "sections">) {
  const trip = a.type === "outing" || a.type === "camp";
  if (!trip) return audience(t, locale, a);
  if (a.allSections) return t(a.type === "camp" ? "activity.campOfAll" : "activity.outingOfAll");
  return t(a.type === "camp" ? "activity.campOf" : "activity.outingOf", { who: audience(t, locale, a) });
}

export interface MemberState {
  icon?: IconName;
  text: string;
}
/** How each one of the family is. */
export function memberState(t: T, locale: Locale, m: ActivityMember, a: Pick<FamilyActivity, "allSections" | "sections">): MemberState {
  const { signup } = m;
  if (signup && isLive(signup.status)) {
    if (signup.status === "waiting") return { icon: "clock", text: t("activity.waiting") };
    if (signup.status === "place-offered") return { icon: "attention", text: t("activity.offered") };
    const missing = signup.status === "authorization-pending" ? "activity.toSign" : signup.authorization === "to-sign-again" ? "activity.toSignAgain" : undefined;
    if (!missing) return { icon: "check", text: t(m.isMe ? "activity.hasPlaceMe" : "activity.hasPlace") };
    return { icon: "attention", text: m.canSignUp ? t(missing) : t("activity.toSignBy", { names: joinNames(locale, m.whoCanSign) }) };
  }
  return m.called ? { text: t(m.isMe ? "activity.notYetMe" : "activity.notYet") } : { icon: "ban", text: t("activity.onlyFor", { who: audience(t, locale, a) }) };
}

/** «18 €», and with cents only if there are. */
export const price = (locale: Locale, cents: number) =>
  new Intl.NumberFormat(documentLanguage(locale), { style: "currency", currency: "EUR", minimumFractionDigits: cents % 100 === 0 ? 0 : 2 }).format(cents / 100);
