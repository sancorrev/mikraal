import type { Locale } from "./i18n";

/** Amounts are always cents, and only here they become what somebody reads or writes. */

const cache = new Map<string, Intl.NumberFormat>();

/** «18 €», «1.284,50 €»: with its cents only if it has them. */
export function euros(cents: number, locale: Locale = "es-ES"): string {
  const digits = cents % 100 === 0 ? 0 : 2;
  const key = `${locale}/${digits}`;
  const format = cache.get(key) ?? new Intl.NumberFormat(locale, { style: "currency", currency: "EUR", useGrouping: true, minimumFractionDigits: digits });
  cache.set(key, format);
  return format.format(cents / 100);
}

/** What the contract takes at most for one thing. */
export const MOST_CENTS = 1_000_000;

/** «18», «18,5» or «18.50» in cents; empty is zero. `undefined` if it is not an amount. */
export const centsOf = (written: string) => centsUpTo(MOST_CENTS, written);

export function centsUpTo(most: number, written: string): number | undefined {
  const parts = /^(\d{1,6})(?:[.,](\d{1,2}))?$/.exec(written.trim() || "0");
  if (!parts) return undefined;
  const cents = Number(parts[1]) * 100 + Number((parts[2] ?? "").padEnd(2, "0"));
  return cents <= most ? cents : undefined;
}

/** As it is written in a field: «18» or «18,50». */
export const writtenAmount = (cents: number) => (cents % 100 === 0 ? String(cents / 100) : (cents / 100).toFixed(2).replace(".", ","));

/** «+ 300 €» or «− 420 €»: what came in and what went out, not only by its colour. */
export const signedEuros = (cents: number, locale: Locale = "es-ES") => (cents === 0 ? euros(0, locale) : `${cents < 0 ? "−" : "+"}\u00a0${euros(Math.abs(cents), locale)}`);
