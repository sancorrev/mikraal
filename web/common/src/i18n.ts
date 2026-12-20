import { esES } from "./i18n/es-ES";

export type Locale = "es-ES" | "ca-ES" | "ca-ES-valencia" | "eu-ES";
export type MessageKey = keyof typeof esES;
type Catalogue = Partial<Record<MessageKey, string>>;

// Only es-ES exists for now. Missing translations are not invented: they fall back.
const catalogues: Record<Locale, Catalogue> = { "es-ES": esES, "ca-ES": {}, "ca-ES-valencia": {}, "eu-ES": {} };

/** Valencian falls back to Catalan, and any language to Spanish. */
export function fallbackChain(locale: Locale): Locale[] {
  if (locale === "ca-ES-valencia") return ["ca-ES-valencia", "ca-ES", "es-ES"];
  return locale === "es-ES" ? ["es-ES"] : [locale, "es-ES"];
}

export function t(key: MessageKey, locale: Locale = "es-ES"): string {
  for (const l of fallbackChain(locale)) {
    const text = catalogues[l][key];
    if (text !== undefined) return text;
  }
  return esES[key];
}
