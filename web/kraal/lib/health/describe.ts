import type { Translate } from "../i18n";
import { relationshipText } from "../relationship";
import { answerOf, extraOf, fieldIdOf, isDetail, isList, type BlockId } from "./blocks";
import type { HealthAnswer, HealthContent, HealthField } from "./types";

/** One of the things a block has: an allergy, a medicine, somebody to call or just a text. */
export interface Entry {
  title: string;
  facts: readonly { label: string; value: string }[];
}

/** A block as it is read, with the words of the family exactly as they wrote them. */
export interface ReadBlock {
  id: BlockId;
  label: string;
  /** Missing when a text or a list of people is the answer. */
  answer?: HealthAnswer;
  entries: readonly Entry[];
}

export function blockName(t: Translate, block: BlockId, fields: readonly HealthField[]): string {
  if (block === "emergencyContacts" || isList(block) || isDetail(block)) return t(`health.${block}`);
  return fields.find(({ id }) => id === fieldIdOf(block))?.label ?? t("health.oldQuestion");
}

export const yesNo = (t: Translate, isYes: boolean) => t(isYes ? "health.yes" : "health.no");

const facts = (all: readonly (readonly [label: string, value: string | undefined])[]) =>
  all.flatMap(([label, value]) => (value ? [{ label, value }] : []));

function entriesOf(t: Translate, content: HealthContent, block: BlockId): Entry[] {
  if (block === "allergies") {
    return content.allergies.items.map(({ what, reaction, action }) => ({
      title: what,
      facts: facts([[t("health.reaction"), reaction], [t("health.action"), action]]),
    }));
  }
  if (block === "medication") {
    return content.medication.items.map(({ name, dose, schedule, carriesIt }) => ({
      title: name,
      facts: facts([[t("health.dose"), dose], [t("health.schedule"), schedule], [t("health.carriesIt"), yesNo(t, carriesIt)]]),
    }));
  }
  if (block === "emergencyContacts") {
    return content.emergencyContacts.map(({ name, phone, relationship }) => ({
      title: name,
      facts: facts([[t("health.relationship"), relationshipText(t, relationship) ?? relationship], [t("health.phone"), phone]]),
    }));
  }
  const text = isDetail(block) ? content[block].details : extraOf(content, block)?.text;
  return text ? [{ title: text, facts: [] }] : [];
}

export const readBlock = (t: Translate, content: HealthContent, block: BlockId, fields: readonly HealthField[]): ReadBlock => ({
  id: block,
  label: blockName(t, block, fields),
  answer: answerOf(content, block),
  entries: entriesOf(t, content, block),
});
