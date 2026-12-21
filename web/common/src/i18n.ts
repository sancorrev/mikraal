import { esES } from "./i18n/es-ES";

export type Locale = "es-ES" | "ca-ES" | "ca-ES-valencia" | "eu-ES";
export const LOCALES: readonly Locale[] = ["es-ES", "ca-ES", "ca-ES-valencia", "eu-ES"];
export type MessageKey = keyof typeof esES;
type Catalogue = Partial<Record<MessageKey, string>>;

// Only es-ES exists for now. Missing translations are not invented: they fall back.
const catalogues: Record<Locale, Catalogue> = { "es-ES": esES, "ca-ES": {}, "ca-ES-valencia": {}, "eu-ES": {} };

export function isLocale(value: unknown): value is Locale {
  return LOCALES.includes(value as Locale);
}

/** Valencian falls back to Catalan, and any language to Spanish. */
export function fallbackChain(locale: Locale): Locale[] {
  if (locale === "ca-ES-valencia") return ["ca-ES-valencia", "ca-ES", "es-ES"];
  return locale === "es-ES" ? ["es-ES"] : [locale, "es-ES"];
}

export function t(key: MessageKey, locale: Locale = "es-ES", values?: Record<string, string | number>): string {
  let text: string = esES[key];
  for (const l of fallbackChain(locale)) {
    const found = catalogues[l][key];
    if (found !== undefined) {
      text = found;
      break;
    }
  }
  return values ? text.replace(/\{(\w+)\}/g, (all, name: string) => String(values[name] ?? all)) : text;
}

/**
 * The language the texts are really in, for `<html lang>`: the first of the chain whose catalogue has
 * texts. A screen reader then reads Spanish fallbacks with a Spanish voice.
 */
export function documentLanguage(locale: Locale): Locale {
  return fallbackChain(locale).find((l) => Object.keys(catalogues[l]).length > 0) ?? "es-ES";
}
