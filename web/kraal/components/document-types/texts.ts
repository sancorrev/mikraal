import type { Choice } from "@/lib/choices";
import type { DocumentType } from "@/lib/document-types/types";
import type { Translate } from "@/lib/i18n";
import type { Status } from "../StatusChip";

export const isSigned = ({ documentClass }: Pick<DocumentType, "documentClass">) => documentClass === "read-and-sign";

/** «Tropa, Clan». A section with nobody in the roster has no name here: it is said that there is one more. */
export function sectionsText(t: Translate, { allSections, sectionIds = [] }: DocumentType["appliesTo"], known: readonly Choice[]): string {
  if (allSections) return t("types.everySection");
  const names = known.filter(({ id }) => sectionIds.includes(id)).map(({ name }) => name);
  const unnamed = sectionIds.length - names.length;
  return [...names, ...(unnamed > 0 ? [t("types.emptySections", { count: unnamed })] : [])].join(", ");
}

/** Whether the families have it in view. One to be signed without a published text is not, and that asks for something. */
export function typeStatus(t: Translate, { archived, documentClass, currentTextVersion }: DocumentType): Status {
  if (archived) return { kind: "neutral", label: t("types.state.archived") };
  if (documentClass !== "read-and-sign") return { kind: "done", label: t("types.state.used") };
  return currentTextVersion === undefined
    ? { kind: "action", label: t("types.state.noText") }
    : { kind: "done", label: t("types.state.version", { version: currentTextVersion }) };
}
