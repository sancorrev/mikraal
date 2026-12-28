import type { Locale } from "./i18n";

/** The formats of docs/diseno/guia-familias.md. The locale is the one the texts are really in. */

const part = (parts: Intl.DateTimeFormatPart[], type: Intl.DateTimeFormatPartTypes) =>
  parts.find((p) => p.type === type)?.value.replace(/\.$/, "") ?? "";

/** «2026-11-02» is a day, not a moment: it is the same one in every time zone. */
const isDay = (value: string) => /^\d{4}-\d{2}-\d{2}$/.test(value);

/** 128450 cents → «1.284,50 €». */
export function money(cents: number, locale: Locale = "es-ES"): string {
  return new Intl.NumberFormat(locale, { style: "currency", currency: "EUR", useGrouping: true }).format(cents / 100);
}

/** «lun 2 nov», in lists. A moment is told in the group's time zone (there are groups in the Canaries). */
export function shortDate(value: string, timeZone: string, locale: Locale = "es-ES"): string {
  const parts = new Intl.DateTimeFormat(locale, {
    weekday: "short",
    day: "numeric",
    month: "short",
    timeZone: isDay(value) ? "UTC" : timeZone,
  }).formatToParts(new Date(value));
  return `${part(parts, "weekday")} ${part(parts, "day")} ${part(parts, "month")}`;
}

/** 2026 → «2026–27»: the round is named after the two years it touches. */
export function roundName(startYear: number): string {
  return `${startYear}–${String((startYear + 1) % 100).padStart(2, "0")}`;
}
