import type { MessageKey } from "@mikraal/common/i18n";
import type { EnrollmentGuardian, Relationship } from "@/lib/enrollment/types";

export const RELATIONSHIPS: readonly Relationship[] = ["mother", "father", "legal-guardian"];

export const isRelationship = (v: string | undefined): v is Relationship => RELATIONSHIPS.includes(v as Relationship);

/** «Madre», or what came from elsewhere as it is. */
export function relationshipText(t: (key: MessageKey) => string, value: string | undefined) {
  if (!value) return "";
  return isRelationship(value) ? t(`relationship.${value}`) : value;
}

export const initials = (g: Pick<EnrollmentGuardian, "name" | "surnames">) =>
  `${g.name.trim().charAt(0)}${g.surnames.trim().charAt(0)}`.toLocaleUpperCase("es");

export const fullName = (g: Pick<EnrollmentGuardian, "name" | "surnames">) => `${g.name} ${g.surnames}`.trim();
