import { documentLanguage, type Locale } from "@mikraal/common/i18n";
import type { DateParts } from "@mikraal/common/enrollment";
import { shortDate } from "@mikraal/common/formats";

/**
 * Dates in the language the texts are really shown in (while a catalogue is missing, Spanish), so a
 * Spanish sentence never carries a month in another language.
 */
const format = (locale: Locale, options: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat(documentLanguage(locale), { ...options, timeZone: "UTC" });

/** «mayo», or «may» where the long names do not fit (the wheel, with big text). */
export const monthName = (locale: Locale, month: number, width: "long" | "short" = "long") =>
  format(locale, { month: width }).format(Date.UTC(2000, month - 1, 1));

/** «14 de mayo de 2014». */
export const longDate = (locale: Locale, { year, month, day }: DateParts) =>
  format(locale, { day: "numeric", month: "long", year: "numeric" }).format(Date.UTC(year, month - 1, day));

/** «21 de diciembre», for a moment, in the device's time zone. */
export const dayAndMonth = (locale: Locale, iso: string) =>
  new Intl.DateTimeFormat(documentLanguage(locale), { day: "numeric", month: "long" }).format(new Date(iso));

export const isToday = (iso: string, now = new Date()) => new Date(iso).toDateString() === now.toDateString();

/**
 * The zone a moment is told in. It should be the group's (there are groups in the Canaries), but the families contract
 * does not give it (decision S221), so it is the device's.
 */
export const momentZone = () => new Intl.DateTimeFormat().resolvedOptions().timeZone;

/** A date never breaks over two lines. */
const together = (text: string) => threeLetters(text).replaceAll(" ", "\u00a0");

/** The designs write «sep», with three letters as the other months; the browsers, «sept». */
const threeLetters = (text: string) => text.replace(/\bsept\b/, "sep");

const isDay = (value: string) => /^\d{4}-\d{2}-\d{2}$/.test(value);

function plain(locale: Locale, value: string, options: Intl.DateTimeFormatOptions, zone = momentZone()) {
  const parts = new Intl.DateTimeFormat(documentLanguage(locale), {
    day: "numeric",
    month: "short",
    ...options,
    // «2028-06-30» is a day, the same one in every zone.
    timeZone: isDay(value) ? "UTC" : zone,
  }).formatToParts(new Date(value));
  const part = (type: Intl.DateTimeFormatPartTypes) => parts.find((p) => p.type === type)?.value.replace(/\.$/, "");
  return { date: [part("day"), part("month"), part("year")].filter(Boolean).join(" "), time: `${part("hour")}:${part("minute")}` };
}

/** «jue 5 nov». `zone`, if the group's is known. */
export const weekdayDate = (locale: Locale, value: string, zone = momentZone()) => together(shortDate(value, zone, documentLanguage(locale)));

/** «sáb 14 nov 2026». */
export const weekdayDateYear = (locale: Locale, value: string) => `${weekdayDate(locale, value)}\u00a0${dayMonthYear(locale, value).split("\u00a0").at(-1)}`;

/** «10 nov». */
export const dayMonth = (locale: Locale, value: string) => together(plain(locale, value, {}).date);

/** «16 nov 2026». */
export const dayMonthYear = (locale: Locale, value: string) => together(plain(locale, value, { year: "numeric" }).date);

/** «12 nov 2026, 18:42». */
export function dateAndTime(locale: Locale, value: string) {
  const { date, time } = plain(locale, value, { year: "numeric", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
  return `${together(date)}, ${time}`;
}

/** «18:42». `zone`, if the group's is known. */
export const timeOfDay = (locale: Locale, value: string, zone?: string) => plain(locale, value, { hour: "2-digit", minute: "2-digit", hourCycle: "h23" }, zone).time;

/** «30 de junio de 2028», from an ISO day. */
export function longDay(locale: Locale, isoDay: string) {
  const [year = 0, month = 1, day = 1] = isoDay.split("-").map(Number);
  return longDate(locale, { year, month, day });
}
