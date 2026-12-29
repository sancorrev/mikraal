import { LANGUAGE_NAMES } from "@mikraal/common/i18n/es-ES";
import { LOCALES, type Locale } from "@mikraal/common/i18n";
import { LOCALE_COOKIE } from "./locale";

const LANG_ATTR: Record<Locale, string> = { "es-ES": "es", "ca-ES": "ca", "ca-ES-valencia": "ca-valencia", "eu-ES": "eu" };

/** The languages to choose from, each in its own. */
export const LANGUAGE_OPTIONS = LOCALES.map((l) => ({ value: l, label: LANGUAGE_NAMES[l], lang: LANG_ATTR[l] }));

/** Sets the app language at once: the next render already uses it. */
export function applyLanguage(locale: Locale) {
  const secure = location.protocol === "https:" ? "; Secure" : "";
  document.cookie = `${LOCALE_COOKIE}=${locale}; Path=/; Max-Age=${60 * 60 * 24 * 400}; SameSite=Lax${secure}`;
}
