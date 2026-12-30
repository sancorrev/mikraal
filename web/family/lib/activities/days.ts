import { documentLanguage, type Locale, type MessageKey } from "@mikraal/common/i18n";
import { momentZone, monthName, timeOfDay, weekdayDate } from "../dates";
import { capital } from "../health/describe";
import type { ActivityDates } from "./types";

type T = (key: MessageKey, values?: Record<string, string | number>) => string;

/** Days as «2026-11-14», the same one in every time zone. Everything here is by the group's clock. */
const utc = (day: string) => new Date(`${day}T00:00:00Z`);
const iso = (date: Date) => date.toISOString().slice(0, 10);

/** How far ahead it looks: what is further is not planned yet, and the server takes little more than that. */
export const AHEAD = 365;

export function addDays(day: string, days: number): string {
  const date = utc(day);
  date.setUTCDate(date.getUTCDate() + days);
  return iso(date);
}
/** How many days it takes, the first and the last included. */
export const daysOf = ({ startDate, endDate }: Pick<ActivityDates, "startDate" | "endDate">) => Math.round((utc(endDate).getTime() - utc(startDate).getTime()) / 86_400_000) + 1;
export const isLong = (dates: ActivityDates) => dates.endDate > dates.startDate;
/** Today where the group is. */
export const todayIn = (zone = momentZone(), now = new Date()) => new Intl.DateTimeFormat("sv-SE", { timeZone: zone }).format(now);
export const isDay = (value: string | null | undefined): value is string => Boolean(value && /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(utc(value).getTime()) && iso(utc(value)) === value);

const named = (locale: Locale, day: string, options: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat(documentLanguage(locale), { ...options, timeZone: "UTC" }).format(utc(day));
/** «sábado». */
export const weekday = (locale: Locale, day: string) => named(locale, day, { weekday: "long" });
/** «sáb». */
export const shortWeekday = (locale: Locale, day: string) => named(locale, day, { weekday: "short" }).replace(/\.$/, "");
export const numberOf = (day: string) => Number(day.slice(8));
/** «Sábado 14». */
export const dayHeading = (locale: Locale, day: string) => `${capital(weekday(locale, day), locale)}\u00a0${numberOf(day)}`;
/** «14 de noviembre». */
export const dayOfMonth = (locale: Locale, day: string) => named(locale, day, { day: "numeric", month: "long" });

/** «Noviembre», and with its year if it is another one. */
export function monthTitle(locale: Locale, month: string, today: string) {
  const name = capital(monthName(locale, Number(month.slice(5, 7))), locale);
  return month.slice(0, 4) === today.slice(0, 4) ? name : `${name} ${month.slice(0, 4)}`;
}

const sameMonth = ({ startDate, endDate }: ActivityDates) => startDate.slice(0, 7) === endDate.slice(0, 7);
/** «sáb 14», without its month. */
const inItsMonth = (locale: Locale, day: string) => `${shortWeekday(locale, day)}\u00a0${numberOf(day)}`;

/** «Sáb 14 a dom 15 nov», «Sáb 28 nov a mar 1 dic» or «Sáb 28 nov». */
export function span(t: T, locale: Locale, dates: ActivityDates) {
  const end = weekdayDate(locale, dates.endDate);
  if (!isLong(dates)) return capital(end, locale);
  const start = sameMonth(dates) ? inItsMonth(locale, dates.startDate) : weekdayDate(locale, dates.startDate);
  return capital(t("activity.span", { start, end }), locale);
}

const monthOf = (locale: Locale, day: string) => monthName(locale, Number(day.slice(5, 7)));
/** «del sáb 14 al dom 15 de noviembre» or «el sáb 28 de noviembre», in the middle of a sentence. */
export function spanSentence(t: T, locale: Locale, dates: ActivityDates) {
  const whole = (day: string) => t("activity.dayOfMonth", { day: inItsMonth(locale, day), month: monthOf(locale, day) });
  if (!isLong(dates)) return t("activity.onDay", { day: whole(dates.startDate) });
  return t("activity.fromDayToDay", { start: sameMonth(dates) ? inItsMonth(locale, dates.startDate) : whole(dates.startDate), end: whole(dates.endDate) });
}

/** «9:00», as the designs write the time of an activity. */
export const clock = (time: string) => time.replace(/^0/, "");

/** How far a zone is from UTC on that day, in minutes. */
function offset(zone: string, day: string) {
  const at = new Date(`${day}T12:00:00Z`);
  const there = new Intl.DateTimeFormat("sv-SE", { timeZone: zone, dateStyle: "short", timeStyle: "medium" }).format(at);
  return Math.round((new Date(`${there.replace(" ", "T")}Z`).getTime() - at.getTime()) / 60_000);
}
/** Whether the phone shows another time than the group's clock that day. */
export const anotherClock = (zone: string, day: string) => offset(zone, day) !== offset(momentZone(), day);

/** In the list: «11:00 a 13:00», «18:30» or «2 días». Nothing if it takes a whole day. */
export function shortTime(t: T, dates: ActivityDates) {
  if (isLong(dates)) return t("activity.days", { count: daysOf(dates) });
  if (!dates.startTime) return "";
  return dates.endTime ? t("activity.fromTo", { start: clock(dates.startTime), end: clock(dates.endTime) }) : clock(dates.startTime);
}

/** The words of the time of an activity: a trip leaves and comes back, a cancelled one was going to be. */
const SAID = {
  trip: { both: "activity.leavesReturns", start: "activity.leaves", from: "activity.from", at: "activity.at" },
  other: { both: "activity.startsEnds", start: "activity.starts", from: "activity.from", at: "activity.at" },
  cancelled: { both: "activity.wasStartsEnds", start: "activity.wasStarts", from: "activity.wasFrom", at: "activity.wasAt" },
} as const satisfies Record<string, Record<string, MessageKey>>;

/** «Sale el sábado a las 9:00 y vuelve el domingo a las 13:00», «De 9:00 a 18:00», or nothing if no time was said. */
export function timeSentence(t: T, locale: Locale, dates: ActivityDates, zone: string, how: keyof typeof SAID) {
  const { startTime, endTime, startDate, endDate } = dates;
  if (!startTime) return "";
  const words = SAID[how];
  // «el sábado» would be either of the two when it takes a week or more.
  const day = (d: string) => (daysOf(dates) > 7 ? weekdayDate(locale, d) : weekday(locale, d));
  const start = clock(startTime);
  const said = !isLong(dates)
    ? endTime ? t(words.from, { start, end: clock(endTime) }) : t(words.at, { time: start })
    : endTime ? t(words.both, { startDay: day(startDate), start, endDay: day(endDate), end: clock(endTime) }) : t(words.start, { day: day(startDate), start });
  return anotherClock(zone, startDate) ? t("notices.groupClock", { time: said }) : said;
}

/** «Hasta mañana, vie 6 nov, a las 18:00», by the group's clock. */
export function untilMoment(t: T, locale: Locale, at: string, zone: string, now = new Date()) {
  const day = todayIn(zone, new Date(at));
  const today = todayIn(zone, now);
  const when = weekdayDate(locale, day);
  const said = day === today ? t("activity.today", { when }) : day === addDays(today, 1) ? t("activity.tomorrow", { when }) : t("activity.theDay", { when });
  const until = t("activity.untilMoment", { day: said, time: clock(timeOfDay(locale, at, zone)) });
  return anotherClock(zone, day) ? t("notices.groupClock", { time: until }) : until;
}

