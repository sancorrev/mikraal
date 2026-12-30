import { todayIn } from "../dates";
import type { Locale } from "../i18n";
import type { ActivityDates, Span } from "./types";

/** Days are the group's, as the contract writes them: `2026-11-14`. They are worked out in UTC, where every day has 24 hours. */

const DAY = 86_400_000;
const at = (day: string) => Date.parse(`${day}T00:00:00Z`);
export const addDays = (day: string, days: number) => new Date(at(day) + days * DAY).toISOString().slice(0, 10);
export const daysBetween = (from: string, to: string) => Math.round((at(to) - at(from)) / DAY);
export const daysOf = ({ startDate, endDate }: ActivityDates) => daysBetween(startDate, endDate) + 1;
export const dayNumber = (day: string) => Number(day.slice(8));

/** The most days that can be asked for at once, both ends included. */
const MOST = 400;
/** A draft whose date went by is still there for a while: it only needs another one. */
const LATE_DRAFTS = 35;

/** What is coming, with the drafts. */
export const ahead = (today: string): Span => ({ from: addDays(today, -LATE_DRAFTS), to: addDays(today, MOST - LATE_DRAFTS - 1) });
/** What already went by, in a bit more than a year. */
export const behind = (today: string): Span => ({ from: addDays(today, -MOST), to: addDays(today, -1) });

/** «sáb 14 nov»: without the dots and the comma some languages put. */
const format = (options: Intl.DateTimeFormatOptions) => (day: string, locale: Locale = "es-ES") =>
  new Intl.DateTimeFormat(locale, { ...options, timeZone: "UTC" }).format(at(day)).replaceAll(".", "").replace(",", "");
export const shortDay = format({ weekday: "short", day: "numeric", month: "short" });
export const weekday = format({ weekday: "short" });
export const longWeekday = format({ weekday: "long" });
export const monthName = format({ month: "short" });

/** The day of a moment, in the group. */
export const dayOf = (moment: string, timeZone: string) => todayIn(timeZone, new Date(moment));

/** «9:00»: the contract writes `09:00`. */
export const clock = (time: string) => time.replace(/^0(?=\d:)/, "");
