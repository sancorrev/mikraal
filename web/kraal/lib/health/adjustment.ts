import type { Schemas } from "../api/client";
import { answerOf, blocksOf, extraOf, fieldIdOf, isDetail, isList, isSameBlock, type BlockId, type ExtraBlock } from "./blocks";
import type { HealthAdjustment, HealthAnswer, HealthContact, HealthContent, HealthField } from "./types";

/** Limits of the contract. */
export const LIMITS = {
  items: 20,
  contacts: 5,
  details: 2000,
  message: 1000,
  what: 500,
  reaction: 1000,
  action: 1000,
  medicine: 200,
  dose: 500,
  schedule: 1000,
  contactName: 200,
  shortestPhone: 3,
  phone: 40,
  relationship: 60,
} as const;

/** What it starts with: what the family sent, without the answers to questions the group no longer asks. */
export function startingContent(submitted: HealthContent, fields: readonly HealthField[]): HealthContent {
  const extraFields = submitted.extraFields?.filter(({ fieldId }) => fields.some(({ id }) => id === fieldId));
  return { ...submitted, ...(extraFields && { extraFields }) };
}

const EMPTY_ALLERGY: Schemas["HealthAllergy"] = { what: "" };
const EMPTY_MEDICINE: Schemas["HealthMedicine"] = { name: "", carriesIt: false };
export const EMPTY_CONTACT: HealthContact = { name: "", phone: "" };

/** Changes the answer of a block. With «yes» there is somewhere to write; with the others, nothing stays written. */
export function withAnswer(content: HealthContent, block: Exclude<BlockId, "emergencyContacts">, answer: HealthAnswer): HealthContent {
  const isYes = answer === "yes";
  if (block === "allergies") return { ...content, allergies: { answer, items: isYes ? orOne(content.allergies.items, EMPTY_ALLERGY) : [] } };
  if (block === "medication") return { ...content, medication: { answer, items: isYes ? orOne(content.medication.items, EMPTY_MEDICINE) : [] } };
  if (isDetail(block)) return { ...content, [block]: isYes ? { answer, details: content[block].details ?? "" } : { answer } };
  return withExtra(content, block, { answer });
}

const orOne = <T>(items: readonly T[], empty: T): T[] => (items.length > 0 ? [...items] : [empty]);

export const EMPTY_ITEM = { allergies: EMPTY_ALLERGY, medication: EMPTY_MEDICINE } as const;

export function withExtra(content: HealthContent, block: ExtraBlock, value: { answer?: HealthAnswer; text?: string }): HealthContent {
  const fieldId = fieldIdOf(block);
  const others = content.extraFields?.filter((one) => one.fieldId !== fieldId) ?? [];
  return { ...content, extraFields: [...others, { fieldId, ...value }] };
}

/** Without spaces around, and without what was left empty. */
const written = <T extends object>(item: T): T =>
  Object.fromEntries(
    Object.entries(item).flatMap(([key, value]: [string, unknown]) => {
      if (typeof value !== "string") return [[key, value]];
      return value.trim() ? [[key, value.trim()]] : [];
    }),
  ) as T;

/** What is sent. What nobody has touched goes exactly as the family wrote it. */
export function adjustedContent(submitted: HealthContent, draft: HealthContent, fields: readonly HealthField[]): HealthContent {
  const start = startingContent(submitted, fields);
  const isTouched = (block: BlockId) => !isSameBlock(start, draft, block);
  const extras = blocksOf(fields).flatMap((block) => {
    if (block === "emergencyContacts" || isList(block) || isDetail(block)) return [];
    if (!isTouched(block)) return extraOf(start, block) ?? [];
    const { text, ...rest } = extraOf(draft, block)!;
    if (text === undefined) return rest;
    return text.trim() ? { ...rest, text: text.trim() } : [];
  });
  return {
    allergies: isTouched("allergies") ? { ...draft.allergies, items: draft.allergies.items.map(written) } : start.allergies,
    medication: isTouched("medication") ? { ...draft.medication, items: draft.medication.items.map(written) } : start.medication,
    diet: isTouched("diet") ? written(draft.diet) : start.diet,
    conditions: isTouched("conditions") ? written(draft.conditions) : start.conditions,
    observations: isTouched("observations") ? written(draft.observations) : start.observations,
    emergencyContacts: isTouched("emergencyContacts") ? draft.emergencyContacts.map(written) : start.emergencyContacts,
    ...((start.extraFields || extras.length > 0) && { extraFields: extras }),
  };
}

/** What is missing in a block that has been corrected. */
export type BlockGap = "no-items" | "no-what" | "no-medicine" | "no-details" | "no-contact";
export type AdjustmentGap = { kind: "no-change" } | { kind: BlockGap; block: BlockId };

function blockGap(draft: HealthContent, block: BlockId): BlockGap | undefined {
  if (block === "emergencyContacts") {
    const isWhole = ({ name, phone }: { name: string; phone: string }) => name.trim() !== "" && phone.trim().length >= LIMITS.shortestPhone;
    return draft.emergencyContacts.every(isWhole) ? undefined : "no-contact";
  }
  if (answerOf(draft, block) !== "yes") return undefined;
  if (isList(block) && draft[block].items.length === 0) return "no-items";
  if (block === "allergies") return draft.allergies.items.every(({ what }) => what.trim()) ? undefined : "no-what";
  if (block === "medication") return draft.medication.items.every(({ name }) => name.trim()) ? undefined : "no-medicine";
  return isDetail(block) && !draft[block].details?.trim() ? "no-details" : undefined;
}

export function adjustmentGap(submitted: HealthContent, draft: HealthContent, fields: readonly HealthField[]): AdjustmentGap | undefined {
  const start = startingContent(submitted, fields);
  const blocks = blocksOf(fields);
  const touched = blocks.filter((block) => !isSameBlock(start, draft, block));
  for (const block of touched) {
    const kind = blockGap(draft, block);
    if (kind) return { kind, block };
  }
  const result = adjustedContent(submitted, draft, fields);
  return blocks.every((block) => isSameBlock(start, result, block)) ? { kind: "no-change" } : undefined;
}

export const adjustmentOf = (submitted: HealthContent, draft: HealthContent, fields: readonly HealthField[], familyMessage: string): HealthAdjustment => ({
  content: adjustedContent(submitted, draft, fields),
  ...(familyMessage.trim() && { familyMessage: familyMessage.trim() }),
});
