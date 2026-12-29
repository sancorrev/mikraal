import type { HealthContent, HealthFormField } from "./types";

/** The questions of the health record. Each one is a step the first time, and what can be chosen to change later. */
export type OwnQuestion = "allergies" | "medication" | "diet" | "conditions" | "observations" | "contacts";
export type Question = OwnQuestion | `extra:${string}`;

/** Those answered with «yes» and what it is, with their own words. */
export type ListQuestion = "allergies" | "medication";
export type DetailQuestion = "diet" | "conditions" | "observations";
export const isList = (q: Question): q is ListQuestion => q === "allergies" || q === "medication";
export const isDetail = (q: Question): q is DetailQuestion => q === "diet" || q === "conditions" || q === "observations";

const MIKRAAL: readonly OwnQuestion[] = ["allergies", "medication", "diet", "conditions", "observations"];
const extra = (fields: readonly HealthFormField[]): Question[] => fields.map((f): Question => `extra:${f.id}`);

/** In the order they are asked and shown: mikraal's, the group's and whom to call. */
export const questionsOf = (fields: readonly HealthFormField[]): Question[] => [...MIKRAAL, ...extra(fields), "contacts"];

export const fieldOf = (q: Question, fields: readonly HealthFormField[]) => fields.find((f) => q === `extra:${f.id}`);

/** Nobody has said anything about it, which is not a «no». */
export function isUnanswered(q: Question, content: HealthContent): boolean {
  if (q === "contacts") return content.emergencyContacts.length === 0;
  if (isList(q) || isDetail(q)) return content[q].answer === "unanswered";
  const found = content.extraFields?.find((x) => q === `extra:${x.fieldId}`);
  return !found || (found.text === undefined && (found.answer ?? "unanswered") === "unanswered");
}

export const unansweredCount = (content: HealthContent, fields: readonly HealthFormField[]) =>
  questionsOf(fields).filter((q) => isUnanswered(q, content)).length;
