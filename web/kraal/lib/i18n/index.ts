import { createCatalogue } from "@mikraal/common/catalogue";
import { isLocale, type Locale } from "@mikraal/common/i18n";
import { asApiError } from "../api/errors";
import { esES } from "./es-ES";

export type { Locale } from "@mikraal/common/i18n";
export type MessageKey = keyof typeof esES;
export type Translate = (key: MessageKey, values?: Readonly<Record<string, string | number>>) => string;

export const catalogue = createCatalogue<MessageKey>(esES);

/** The first language of `Accept-Language` that mikraal has. «ca-ES-valencia» also comes as «ca-valencia». */
export function preferredLocale(acceptLanguage: string | null): Locale {
  for (const entry of (acceptLanguage ?? "").split(",")) {
    const tag = entry.split(";")[0]!.trim();
    if (isLocale(tag)) return tag;
    const [language, ...rest] = tag.toLowerCase().split("-");
    if (language === "ca") return rest.includes("valencia") ? "ca-ES-valencia" : "ca-ES";
    if (language === "eu") return "eu-ES";
    if (language === "es") return "es-ES";
  }
  return "es-ES";
}

/** The text for the `code` of an error; one this page does not know gets the general one. */
export function errorKey(error: unknown): MessageKey {
  const key = `errors.${asApiError(error).code}`;
  return catalogue.has(key) ? key : "errors.unknown";
}

/** The name of an area of the summary; one that is new in the server is still shown, with a general name. */
export function areaKey(area: string): MessageKey {
  const key = `area.${area}`;
  return catalogue.has(key) ? key : "area.other";
}
