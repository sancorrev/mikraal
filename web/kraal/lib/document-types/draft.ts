import type { DocumentType, DocumentTypeChange, NewDocumentType, Reviewer, Validity } from "./types";

/** Limits of the contract. */
export const NAME_LENGTH = 120;
export const EXPLANATION_LENGTH = 1000;

/** What is being written of a type. The kind, the category and the answer only count while it does not exist. */
export interface TypeDraft {
  documentClass: DocumentType["documentClass"];
  category: DocumentType["category"];
  answerKind: NonNullable<DocumentType["answerKind"]>;
  name: string;
  explanation: string;
  /** Everybody, also whoever joins a new section. Otherwise, only the chosen ones. */
  isForAll: boolean;
  sectionIds: ReadonlySet<string>;
  reviewer: Reviewer;
  validity: Validity;
  isMandatory: boolean;
}

export const EMPTY_TYPE: TypeDraft = {
  documentClass: "provide",
  category: "administrative",
  answerKind: "acknowledge",
  name: "",
  explanation: "",
  isForAll: true,
  sectionIds: new Set(),
  reviewer: "secretary",
  validity: "round",
  isMandatory: true,
};

export const draftOf = (type: DocumentType): TypeDraft => ({
  documentClass: type.documentClass,
  category: type.category,
  answerKind: type.answerKind ?? "acknowledge",
  name: type.name,
  explanation: type.explanation,
  isForAll: type.appliesTo.allSections,
  sectionIds: new Set(type.appliesTo.sectionIds),
  reviewer: type.reviewer,
  validity: type.validity,
  isMandatory: type.mandatory,
});

type Kind = Pick<TypeDraft, "documentClass" | "category" | "answerKind">;

/** What is medical is never seen by the secretary: they are not offered, and the server would refuse it. */
export const reviewersFor = ({ category }: Pick<Kind, "category">): readonly Reviewer[] =>
  category === "medical" ? ["section_coordinator", "group_coordinator"] : ["secretary", "section_coordinator", "group_coordinator"];

/** What is signed never expires on a date, and a yes or no is asked again every round. */
export function validitiesFor({ documentClass, answerKind }: Pick<Kind, "documentClass" | "answerKind">): readonly Validity[] {
  if (documentClass !== "read-and-sign") return ["round", "expiry-date", "permanent"];
  return answerKind === "yes-no" ? ["round"] : ["round", "permanent"];
}

const allowed = <T>(value: T, options: readonly T[]): T => (options.includes(value) ? value : options[0]!);

/** A change of the draft, with the rest put right: something chosen before may no longer be possible. */
export function withChange(draft: TypeDraft, part: Partial<TypeDraft>): TypeDraft {
  const next = { ...draft, ...part };
  if (next.documentClass === "read-and-sign") next.category = "administrative";
  return { ...next, reviewer: allowed(next.reviewer, reviewersFor(next)), validity: allowed(next.validity, validitiesFor(next)) };
}

export type TypeGap = "no-name" | "no-explanation" | "no-sections";
/** The field each thing is missing in. */
export const FIELD_OF = {
  "no-name": "name",
  "no-explanation": "explanation",
  "no-sections": "sections",
} as const satisfies Record<TypeGap, string>;

/** The first thing that is missing, in the order of the form. */
export function typeGap({ name, explanation, isForAll, sectionIds }: TypeDraft): TypeGap | undefined {
  if (!name.trim()) return "no-name";
  if (!explanation.trim()) return "no-explanation";
  return !isForAll && sectionIds.size === 0 ? "no-sections" : undefined;
}

const appliesTo = ({ isForAll, sectionIds }: TypeDraft): DocumentType["appliesTo"] =>
  isForAll ? { allSections: true } : { allSections: false, sectionIds: [...sectionIds] };

export function newTypeOf(id: string, draft: TypeDraft): NewDocumentType {
  const { documentClass, category, answerKind, name, explanation, reviewer, validity, isMandatory } = draft;
  const common = {
    id, name: name.trim(), explanation: explanation.trim(), category, appliesTo: appliesTo(draft), reviewer, validity, mandatory: isMandatory,
    requiresSignature: documentClass === "read-and-sign",
  };
  return documentClass === "read-and-sign" ? { ...common, documentClass, answerKind } : { ...common, documentClass: "provide" };
}

const sameSections = (a: TypeDraft, b: TypeDraft) =>
  a.isForAll === b.isForAll && (a.isForAll || (a.sectionIds.size === b.sectionIds.size && [...a.sectionIds].every((id) => b.sectionIds.has(id))));

/** Only what has changed: what is not touched here is not written over. Empty, there is nothing to save. */
export function changeOf(type: DocumentType, draft: TypeDraft): DocumentTypeChange {
  const before = draftOf(type);
  const change: DocumentTypeChange = {};
  if (draft.name.trim() !== before.name) change.name = draft.name.trim();
  if (draft.explanation.trim() !== before.explanation) change.explanation = draft.explanation.trim();
  if (!sameSections(before, draft)) change.appliesTo = appliesTo(draft);
  if (draft.reviewer !== before.reviewer) change.reviewer = draft.reviewer;
  if (draft.validity !== before.validity) change.validity = draft.validity;
  if (draft.isMandatory !== before.isMandatory) change.mandatory = draft.isMandatory;
  return change;
}

/** Somebody else has saved meanwhile: what was written here stays, and the rest is as they have left it. */
export function rebased(draft: TypeDraft, before: DocumentType, now: DocumentType): TypeDraft {
  const old = draftOf(before);
  const next = draftOf(now);
  const own = (Object.keys(old) as (keyof TypeDraft)[]).filter((key) => key !== "isForAll" && key !== "sectionIds" && draft[key] !== old[key]);
  const sections = sameSections(draft, old) ? next : draft;
  return {
    ...next,
    ...Object.fromEntries(own.map((key) => [key, draft[key]])),
    isForAll: sections.isForAll,
    sectionIds: sections.sectionIds,
  };
}
