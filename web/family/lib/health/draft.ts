import type { MessageKey } from "@mikraal/common/i18n";
import { fieldOf, isDetail, isList, questionsOf, type DetailQuestion, type Question } from "./questions";
import type { HealthAnswer, HealthContent, HealthExtraAnswer, HealthFormField, HealthRecord } from "./types";

/**
 * What is being written, only in memory. An answer that has not been given yet is `undefined`: nothing starts chosen, and
 * leaving it like that is «unanswered», never «no».
 */
export type DraftAnswer = Exclude<HealthAnswer, "unanswered"> | undefined;

/** `key` tells apart those that are written on screen, which have no id. */
export interface AllergyDraft {
  key: number;
  what: string;
  reaction: string;
  action: string;
}
export interface MedicineDraft {
  key: number;
  name: string;
  dose: string;
  schedule: string;
  carriesIt: DraftAnswer;
}
export interface ContactDraft {
  key: number;
  name: string;
  phone: string;
  relationship: string;
  /** Added by hand: its name is written too. */
  added: boolean;
}
export interface BlockDraft {
  answer: DraftAnswer;
  details: string;
}
export interface HealthDraft extends Record<DetailQuestion, BlockDraft> {
  allergies: { answer: DraftAnswer; items: AllergyDraft[] };
  medication: { answer: DraftAnswer; items: MedicineDraft[] };
  contacts: ContactDraft[];
  /** By the id of the group's question. */
  extra: Record<string, BlockDraft>;
}

export const MAX = { items: 20, contacts: 5, what: 500, long: 1000, medicine: 200, dose: 500, details: 2000, name: 200, phone: 40, relationship: 60 } as const;

let keys = 0;
const nextKey = () => ++keys;
export const newAllergy = (): AllergyDraft => ({ key: nextKey(), what: "", reaction: "", action: "" });
export const newMedicine = (): MedicineDraft => ({ key: nextKey(), name: "", dose: "", schedule: "", carriesIt: undefined });
export const newContact = (): ContactDraft => ({ key: nextKey(), name: "", phone: "", relationship: "", added: true });

const chosen = (answer: HealthAnswer | undefined): DraftAnswer => (answer === "unanswered" ? undefined : answer);

/** What a new change starts from: the one under review, what is approved or, if there is neither, what was rejected. */
export const startingContent = (r: HealthRecord): HealthContent | undefined =>
  r.pendingChange?.submitted ?? r.approved?.content ?? (r.lastResolution?.status === "rejected" ? r.lastResolution.submitted : undefined);

export function draftOf(content: HealthContent | undefined, record: Pick<HealthRecord, "form" | "suggestedContacts">): HealthDraft {
  const block = (q: DetailQuestion): BlockDraft => ({ answer: chosen(content?.[q].answer), details: content?.[q].details ?? "" });
  const contacts = content
    ? content.emergencyContacts.map(({ name, phone, relationship = "" }) => ({ name, phone, relationship }))
    : record.suggestedContacts.map((c) => ({ name: `${c.name} ${c.surnames}`.trim(), phone: "", relationship: c.relationship ?? "" }));
  return {
    allergies: {
      answer: chosen(content?.allergies.answer),
      items: (content?.allergies.items ?? []).map((i) => ({ key: nextKey(), what: i.what, reaction: i.reaction ?? "", action: i.action ?? "" })),
    },
    medication: {
      answer: chosen(content?.medication.answer),
      items: (content?.medication.items ?? []).map((i) => ({ key: nextKey(), name: i.name, dose: i.dose ?? "", schedule: i.schedule ?? "", carriesIt: i.carriesIt ? "yes" : "no" })),
    },
    diet: block("diet"),
    conditions: block("conditions"),
    observations: block("observations"),
    contacts: contacts.slice(0, MAX.contacts).map((c) => ({ ...c, key: nextKey(), added: false })),
    extra: Object.fromEntries(
      record.form.fields.map((f) => {
        const said = content?.extraFields?.find((x) => x.fieldId === f.id);
        return [f.id, { answer: said?.text === undefined ? chosen(said?.answer) : "yes", details: said?.text ?? "" }];
      }),
    ),
  };
}

/** Without the spaces around, and nothing at all if it was left empty. */
const optional = <K extends string>(key: K, value: string) => (value.trim() ? ({ [key]: value.trim() } as Record<K, string>) : {});

export function contentOf(draft: HealthDraft, fields: readonly HealthFormField[]): HealthContent {
  const block = ({ answer, details }: BlockDraft) => ({ answer: answer ?? ("unanswered" as const), ...(answer === "yes" ? optional("details", details) : {}) });
  const { allergies, medication } = draft;
  const extraFields = fields.flatMap((f): HealthExtraAnswer[] => {
    const { answer, details } = draft.extra[f.id] ?? { answer: undefined, details: "" };
    if (f.kind === "text") return details.trim() ? [{ fieldId: f.id, text: details.trim() }] : [];
    return [{ fieldId: f.id, answer: answer ?? "unanswered" }];
  });
  return {
    allergies: {
      answer: allergies.answer ?? "unanswered",
      items: allergies.answer === "yes" ? allergies.items.map((i) => ({ what: i.what.trim(), ...optional("reaction", i.reaction), ...optional("action", i.action) })) : [],
    },
    medication: {
      answer: medication.answer ?? "unanswered",
      items:
        medication.answer === "yes"
          ? medication.items.map((i) => ({ name: i.name.trim(), ...optional("dose", i.dose), ...optional("schedule", i.schedule), carriesIt: i.carriesIt === "yes" }))
          : [],
    },
    diet: block(draft.diet),
    conditions: block(draft.conditions),
    observations: block(draft.observations),
    emergencyContacts: draft.contacts.map((c) => ({ name: c.name.trim(), phone: c.phone.trim(), ...optional("relationship", c.relationship) })),
    ...(extraFields.length > 0 ? { extraFields } : {}),
  };
}

/** The part of a content that answers one question, to compare it. */
function partOf(q: Question, content: HealthContent | undefined): string {
  if (!content) return "";
  if (q === "contacts") return JSON.stringify(content.emergencyContacts);
  if (isList(q) || isDetail(q)) return JSON.stringify(content[q]);
  const said = content.extraFields?.find((x) => q === `extra:${x.fieldId}`);
  return JSON.stringify([said?.answer === "unanswered" ? undefined : said?.answer, said?.text]);
}
export const sameAnswer = (q: Question, a: HealthContent | undefined, b: HealthContent | undefined) => partOf(q, a) === partOf(q, b);

/** Leaves a question without an answer, whatever had been written in it. */
export function cleared(q: Question, draft: HealthDraft): HealthDraft {
  if (q === "contacts") return { ...draft, contacts: [] };
  if (isList(q)) return { ...draft, [q]: { answer: undefined, items: [] } };
  if (isDetail(q)) return { ...draft, [q]: { answer: undefined, details: "" } };
  return { ...draft, extra: { ...draft.extra, [q.slice("extra:".length)]: { answer: undefined, details: "" } } };
}

/** What is left to be able to go on from a question, as the button says it. */
export function missingIn(q: Question, draft: HealthDraft, fields: readonly HealthFormField[]): MessageKey | undefined {
  if (q === "contacts") {
    if (draft.contacts.length === 0) return "health.contacts.none";
    if (draft.contacts.some((c) => !c.name.trim())) return "health.contacts.noName";
    // As the contract asks: three signs at least. mikraal does not correct what is written.
    return draft.contacts.some((c) => c.phone.trim().length < 3 || !/\d/.test(c.phone)) ? "health.contacts.noPhone" : undefined;
  }
  if (q === "allergies") {
    if (!draft.allergies.answer) return "health.choose";
    return draft.allergies.answer === "yes" && draft.allergies.items.some((i) => !i.what.trim()) ? "health.allergies.noName" : undefined;
  }
  if (q === "medication") {
    if (!draft.medication.answer) return "health.choose";
    if (draft.medication.answer === "no") return undefined;
    if (draft.medication.items.some((i) => !i.name.trim())) return "health.medication.noName";
    return draft.medication.items.some((i) => !i.carriesIt) ? "health.medication.sayCarries" : undefined;
  }
  if (isDetail(q)) {
    if (!draft[q].answer) return "health.choose";
    return draft[q].answer === "yes" && !draft[q].details.trim() ? "health.noDetails" : undefined;
  }
  const field = fieldOf(q, fields);
  const said = field && draft.extra[field.id];
  if (field?.kind === "text") return said?.details.trim() ? undefined : "health.noText";
  return said?.answer ? undefined : "health.choose";
}

/**
 * Somebody else changed the record meanwhile: what this person touched stays as they wrote it, and the rest is what there
 * is now, so nothing of the other one's is lost. `both` are the questions the two of them changed.
 */
export function rebased(
  draft: HealthDraft,
  before: { content?: HealthContent; fields: readonly HealthFormField[] },
  now: { content?: HealthContent; record: Pick<HealthRecord, "form" | "suggestedContacts"> },
): { draft: HealthDraft; both: Question[] } {
  const { fields } = now.record.form;
  const mine = contentOf(draft, before.fields);
  const result = draftOf(now.content, now.record);
  const both: Question[] = [];
  for (const q of questionsOf(fields)) {
    if (fieldOf(q, fields) && !fieldOf(q, before.fields)) continue;
    if (sameAnswer(q, mine, before.content)) continue;
    if (!sameAnswer(q, before.content, now.content) && !sameAnswer(q, mine, now.content)) both.push(q);
    if (q === "contacts") result.contacts = draft.contacts;
    else if (q === "allergies") result.allergies = draft.allergies;
    else if (q === "medication") result.medication = draft.medication;
    else if (isDetail(q)) result[q] = draft[q];
    else {
      const id = q.slice("extra:".length);
      result.extra[id] = draft.extra[id]!;
    }
  }
  return { draft: result, both };
}
