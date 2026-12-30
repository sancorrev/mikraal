import { documentLanguage, type Locale, type MessageKey } from "@mikraal/common/i18n";
import type { Relationship } from "./enrollment/types";

interface Named {
  name: string;
  surnames: string;
}

export const RELATIONSHIPS: readonly Relationship[] = ["mother", "father", "legal-guardian"];

export const isRelationship = (v: string | undefined): v is Relationship => RELATIONSHIPS.includes(v as Relationship);

/** «Madre», or what came from elsewhere as it is. */
export function relationshipText(t: (key: MessageKey) => string, value: string | undefined) {
  if (!value) return "";
  return isRelationship(value) ? t(`relationship.${value}`) : value;
}

export const initials = (g: Named) =>
  `${g.name.trim().charAt(0)}${g.surnames.trim().charAt(0)}`.toLocaleUpperCase("es");

export const fullName = (g: Named) => `${g.name} ${g.surnames}`.trim();

/** «Nora y Mario», in the language the texts are really in. */
export const joinNames = (locale: Locale, names: readonly string[]) =>
  new Intl.ListFormat(documentLanguage(locale), { type: "conjunction" }).format(names);

/** «Nora o Mario». */
export const eitherOf = (locale: Locale, names: readonly string[]) =>
  new Intl.ListFormat(documentLanguage(locale), { type: "disjunction" }).format(names);
