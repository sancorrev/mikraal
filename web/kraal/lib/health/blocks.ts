import type { ChangeKind } from "../change";
import type { HealthAnswer, HealthContent, HealthField } from "./types";

/** The parts of a health record, as they are read and corrected: the family's six and one for each question of the group. */
export type ListBlock = "allergies" | "medication";
export type DetailBlock = "diet" | "conditions" | "observations";
export type ExtraBlock = `extra:${string}`;
export type BlockId = ListBlock | DetailBlock | ExtraBlock | "emergencyContacts";

export const isList = (block: BlockId): block is ListBlock => block === "allergies" || block === "medication";
export const isDetail = (block: BlockId): block is DetailBlock => block === "diet" || block === "conditions" || block === "observations";

const extraBlock = (fieldId: string): ExtraBlock => `extra:${fieldId}`;
export const fieldIdOf = (block: ExtraBlock) => block.slice("extra:".length);
export const extraOf = (content: HealthContent, block: ExtraBlock) => content.extraFields?.find(({ fieldId }) => fieldId === fieldIdOf(block));

/**
 * In the order the family fills them in. The answers to a question the group no longer asks go after the ones it does:
 * what the family wrote is never left out without saying so.
 */
export function blocksOf(fields: readonly HealthField[], ...contents: readonly (HealthContent | undefined)[]): BlockId[] {
  const asked = fields.map(({ id }) => id);
  const answered = contents.flatMap((content) => content?.extraFields?.map(({ fieldId }) => fieldId) ?? []);
  return ["allergies", "medication", "diet", "conditions", "observations", ...new Set([...asked, ...answered].map(extraBlock)), "emergencyContacts"];
}

/** «unanswered» is not «no»: nobody has said anything. Nothing when what there is is a text or a list of people. */
export function answerOf(content: HealthContent, block: BlockId): HealthAnswer | undefined {
  if (block === "emergencyContacts") return content.emergencyContacts.length === 0 ? "unanswered" : undefined;
  if (isList(block) || isDetail(block)) return content[block].answer;
  const extra = extraOf(content, block);
  return extra?.text === undefined ? (extra?.answer ?? "unanswered") : undefined;
}

const valueOf = (content: HealthContent, block: BlockId) =>
  block === "emergencyContacts" || isList(block) || isDetail(block) ? content[block] : extraOf(content, block);

/** The same whatever order the fields came in. */
const canonical = (value: unknown): string =>
  JSON.stringify(value, (_, inner: unknown) =>
    inner && typeof inner === "object" && !Array.isArray(inner)
      ? Object.fromEntries(Object.entries(inner).sort(([a], [b]) => a.localeCompare(b)))
      : inner,
  ) ?? "";

export const isSameBlock = (a: HealthContent, b: HealthContent, block: BlockId) =>
  canonical(valueOf(a, block)) === canonical(valueOf(b, block));

/** What happens to a block. To stop being unanswered, or to go back to it, is not just another change. */
export function blockChange(before: HealthContent, after: HealthContent, block: BlockId): ChangeKind {
  if (isSameBlock(before, after, block)) return "same";
  if (answerOf(before, block) === "unanswered") return answerOf(after, block) === "unanswered" ? "same" : "added";
  return answerOf(after, block) === "unanswered" ? "removed" : "changed";
}
