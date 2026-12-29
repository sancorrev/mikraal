import type { Locale, MessageKey } from "@mikraal/common/i18n";
import { relationshipText } from "../people";
import { fieldOf, isDetail, isList, type DetailQuestion, type ListQuestion, type OwnQuestion, type Question } from "./questions";
import type { HealthAccess, HealthAllergy, HealthContact, HealthContent, HealthFormField, HealthMedicine } from "./types";

/**
 * The words of the health record. Every sentence about the person has two: about a child, with their name, and for the
 * account's own record.
 */
export type Translate = (key: MessageKey, values?: Record<string, string | number>) => string;
export interface Person {
  name: string;
  isMe: boolean;
}
type Pair = readonly [child: MessageKey, me: MessageKey];
export const said = (t: Translate, [child, me]: Pair, person: Person) => t(person.isMe ? me : child, { name: person.name });

const TITLE: Record<OwnQuestion, MessageKey> = {
  allergies: "health.allergies",
  medication: "health.medication",
  diet: "health.diet",
  conditions: "health.conditions",
  observations: "health.observations",
  contacts: "health.contacts",
};
const ASK: Record<OwnQuestion, Pair> = {
  allergies: ["health.allergies.ask", "health.allergies.askMe"],
  medication: ["health.medication.ask", "health.medication.askMe"],
  diet: ["health.diet.ask", "health.diet.askMe"],
  conditions: ["health.conditions.ask", "health.conditions.askMe"],
  observations: ["health.observations.ask", "health.observations.askMe"],
  contacts: ["health.contacts.ask", "health.contacts.ask"],
};
/** «No», as a whole sentence. */
const NO: Record<ListQuestion | DetailQuestion, Pair> = {
  allergies: ["health.allergies.no", "health.allergies.noMe"],
  medication: ["health.medication.no", "health.medication.noMe"],
  diet: ["health.diet.no", "health.diet.noMe"],
  conditions: ["health.conditions.no", "health.conditions.noMe"],
  observations: ["health.observations.no", "health.observations.no"],
};
const UNANSWERED: Record<OwnQuestion, Pair> = {
  allergies: ["health.unanswered.any", "health.unanswered.anyMe"],
  medication: ["health.unanswered.medication", "health.unanswered.medicationMe"],
  diet: ["health.unanswered.diet", "health.unanswered.dietMe"],
  conditions: ["health.unanswered.any", "health.unanswered.anyMe"],
  observations: ["health.unanswered.observations", "health.unanswered.observations"],
  contacts: ["health.unanswered.contacts", "health.unanswered.contacts"],
};
export const CARRIES: Pair = ["health.carries", "health.carriesMe"];
export const DETAILS: Record<DetailQuestion, MessageKey> = {
  diet: "health.diet.details",
  conditions: "health.conditions.details",
  observations: "health.observations.details",
};

const isOwn = (q: Question): q is OwnQuestion => q in TITLE;

/** The group's question is told as the group wrote it. */
export const titleOf = (t: Translate, q: Question, fields: readonly HealthFormField[]) => (isOwn(q) ? t(TITLE[q]) : (fieldOf(q, fields)?.label ?? ""));
export const askOf = (t: Translate, q: Question, fields: readonly HealthFormField[], person: Person) => (isOwn(q) ? said(t, ASK[q], person) : titleOf(t, q, fields));
export const noOf = (t: Translate, q: ListQuestion | DetailQuestion, person: Person) => said(t, NO[q], person);
export const unansweredOf = (t: Translate, q: Question, person: Person) => (isOwn(q) ? said(t, UNANSWERED[q], person) : t("health.unanswered.group"));

type Named = readonly [label: string, value: string];
export const REACTION: Pair = ["health.allergies.reaction", "health.allergies.reactionMe"];
export const allergyFields = (t: Translate, a: HealthAllergy, person: Person): Named[] => [
  ...(a.reaction ? [[said(t, REACTION, person), a.reaction] as const] : []),
  ...(a.action ? [[t("health.allergies.action"), a.action] as const] : []),
];
export const medicineFields = (t: Translate, m: HealthMedicine, person: Person): Named[] => [
  ...(m.dose ? [[t("health.medication.dose"), m.dose] as const] : []),
  ...(m.schedule ? [[t("health.medication.schedule"), m.schedule] as const] : []),
  [said(t, CARRIES, person), yesNo(t, m.carriesIt ? "yes" : "no")],
];
export const yesNo = (t: Translate, answer: "yes" | "no") => t(answer === "yes" ? "health.yes" : "health.no");

/** What the group asks: its text, «Sí», «No» or nothing said. */
export function extraText(t: Translate, q: Question, content: HealthContent): string | undefined {
  const found = content.extraFields?.find((x) => q === `extra:${x.fieldId}`);
  if (found?.text !== undefined) return found.text;
  return found?.answer === "yes" || found?.answer === "no" ? yesNo(t, found.answer) : undefined;
}

/** «Madre · 600 000 000». */
export const contactDetail = (t: Translate, c: HealthContact) => [relationshipText(t, c.relationship), c.phone].filter(Boolean).join(" · ");

/** How each question is now, in two or three words, to choose which ones change. */
export function shortAnswer(t: Translate, q: Question, content: HealthContent, person: Person): string {
  const none = t("health.unanswered");
  if (q === "contacts") {
    const count = content.emergencyContacts.length;
    return count === 0 ? none : t(count === 1 ? "health.contacts.one" : "health.contacts.many", { count });
  }
  if (isList(q) || isDetail(q)) {
    const block = content[q];
    if (block.answer === "unanswered") return none;
    if (block.answer === "no") return q === "medication" ? noOf(t, q, person) : t(q === "observations" ? "health.short.noneThere" : person.isMe ? "health.short.noneMe" : "health.short.none");
    const count = isList(q) ? content[q].items.length : 1;
    return t(count === 1 ? "health.short.one" : "health.short.many", { count });
  }
  return extraText(t, q, content) ?? none;
}

/** Two words of who opened it: the contract does not say which section. */
export const positionKey = (a: HealthAccess): MessageKey => (a.position === "group_coordinator" ? "health.accesses.group" : "health.accesses.section");

/** Who in the group sees it, in a sentence and in a row. */
export const sectionWords = (t: Translate, section: string | undefined) => ({
  reviewer: section ? t("reviewer.section", { section }) : t("reviewer.ownSection"),
  row: section ? t("viewer.sectionAndGroup", { section }) : t("viewer.ownSectionAndGroup"),
});
export const capital = (text: string, locale: Locale) => text.charAt(0).toLocaleUpperCase(locale) + text.slice(1);
