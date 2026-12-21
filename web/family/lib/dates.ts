import { documentLanguage, type Locale } from "@mikraal/common/i18n";
import type { DateParts } from "@mikraal/common/enrollment";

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
