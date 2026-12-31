import type { Locale } from "./i18n";

const isDay = (value: string) => /^\d{4}-\d{2}-\d{2}$/.test(value);

/** «11 feb 2014». A day is the same one everywhere; a moment is told in the group's time zone. */
export const fullDate = (value: string, timeZone: string, locale: Locale = "es-ES") =>
  new Intl.DateTimeFormat(locale, { day: "numeric", month: "short", year: "numeric", timeZone: isDay(value) ? "UTC" : timeZone }).format(new Date(value));

/** «2 nov 2026, 10:30», in the group's time zone. */
export const moment = (value: string, timeZone: string, locale: Locale = "es-ES") =>
  new Intl.DateTimeFormat(locale, { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone }).format(new Date(value));

/** The day it is in the group, as the contract writes days: `2026-11-02`. */
export const todayIn = (timeZone: string, now = new Date()) =>
  new Intl.DateTimeFormat("en-CA", { year: "numeric", month: "2-digit", day: "2-digit", timeZone }).format(now);

/** The same day of the next year. 29 February becomes 28, so that it is never more than a year. */
export function yearAfter(day: string): string {
  const [year, rest] = [Number(day.slice(0, 4)) + 1, day.slice(4)];
  return `${year}${rest === "-02-29" ? "-02-28" : rest}`;
}

/** `2026-11-02` with numbers, 02/11/2026: how the server writes the days in its mails. */
export const numericDate = (day: string) => day.split("-").reverse().join("/");

/** Some days after a day. */
export const daysAfter = (day: string, count: number) => new Date(Date.parse(day) + count * 86_400_000).toISOString().slice(0, 10);
