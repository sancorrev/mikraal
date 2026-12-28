import { fallbackChain, type Locale } from "./i18n";

/** One text per key. Spanish has them all; a missing translation is never invented: it falls back. */
export type Texts<Key extends string> = Readonly<Record<Key, string>>;

export interface Catalogue<Key extends string> {
  text(key: Key, locale: Locale, values?: Readonly<Record<string, string | number>>): string;
  has(key: string): key is Key;
  /** The language the texts are really in, for `<html lang>`. */
  documentLanguage(locale: Locale): Locale;
}

/** The catalogue of one application, with the fallback both share (`fallbackChain`). */
export function createCatalogue<Key extends string>(
  spanish: Texts<Key>,
  translations: Partial<Record<Locale, Partial<Texts<Key>>>> = {},
): Catalogue<Key> {
  const all: Partial<Record<Locale, Partial<Texts<Key>>>> = { ...translations, "es-ES": spanish };
  return {
    text(key, locale, values) {
      const source = fallbackChain(locale).find((l) => all[l]?.[key] !== undefined);
      const text = (source && all[source]?.[key]) ?? spanish[key];
      return values ? text.replace(/\{(\w+)\}/g, (whole, name: string) => String(values[name] ?? whole)) : text;
    },
    has: (key): key is Key => Object.hasOwn(spanish, key),
    documentLanguage: (locale) => fallbackChain(locale).find((l) => Object.keys(all[l] ?? {}).length > 0) ?? "es-ES",
  };
}
