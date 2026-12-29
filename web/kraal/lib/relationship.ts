import { catalogue, type Translate } from "./i18n";

/** The relationship comes as a code; one without words here is not shown as a code. */
export function relationshipText(t: Translate, relationship: string | undefined): string | undefined {
  const key = `relationship.${relationship}`;
  return catalogue.has(key) ? t(key) : undefined;
}
