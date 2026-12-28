import type { Locale } from "./i18n";

const isDay = (value: string) => /^\d{4}-\d{2}-\d{2}$/.test(value);

/** «11 feb 2014». A day is the same one everywhere; a moment is told in the group's time zone. */
export const fullDate = (value: string, timeZone: string, locale: Locale = "es-ES") =>
  new Intl.DateTimeFormat(locale, { day: "numeric", month: "short", year: "numeric", timeZone: isDay(value) ? "UTC" : timeZone }).format(new Date(value));

/** «2 nov 2026, 10:30», in the group's time zone. */
export const moment = (value: string, timeZone: string, locale: Locale = "es-ES") =>
  new Intl.DateTimeFormat(locale, { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone }).format(new Date(value));
