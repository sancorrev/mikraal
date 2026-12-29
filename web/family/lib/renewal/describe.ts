import type { Locale, MessageKey } from "@mikraal/common/i18n";
import type { DataField } from "../data-changes/types";
import { FIELDS } from "../data-changes/request";
import { FIELD_TITLE } from "../data-changes/describe";
import { dayMonth, isToday, timeOfDay, weekdayDate } from "../dates";
import type { FamilyDocument } from "../documents/types";
import { joinNames } from "../people";
import { toDeliver, type RenewalRecord } from "./load";
import type { ConsentAnswer, RenewalActor, RenewalMember, RenewalStepName, SavedStep, StepAnswer } from "./types";

type T = (key: MessageKey, values?: Record<string, string | number>) => string;

/** The account's own renewal and nobody else's: it is spoken to, without names. */
export const isOnlyMe = (members: readonly RenewalMember[]) => members.every((m) => m.isMe);
export const namesOf = (locale: Locale, members: readonly RenewalMember[]) => joinNames(locale, members.map((m) => m.member.name));

/** «Sigue en Tropa», or «Pasa a Tropa» if the section changes with the round. */
export const sectionText = (t: T, m: RenewalMember) => t(m.from?.id === m.to.id ? "renewal.stays" : "renewal.moves", { section: m.to.name });

/** «Lo dijiste el 5 sep», «Lo dijo Ana, en tu nombre, el 6 sep». */
export function decidedText(t: T, locale: Locale, { name, isMe, capacity, at }: RenewalActor, onlyMe: boolean) {
  const date = dayMonth(locale, at);
  if (isMe) return t("renewal.said.me", { date });
  return t(onlyMe && capacity === "on-behalf" ? "renewal.said.forMe" : "renewal.said.other", { name, date });
}

/** «Sergio, el 6 sep». */
export function byText(t: T, locale: Locale, { name, isMe, capacity, at }: RenewalActor, onlyMe: boolean) {
  const date = dayMonth(locale, at);
  if (isMe) return t("renewal.on.me", { date });
  return t(onlyMe && capacity === "on-behalf" ? "renewal.on.forMe" : "renewal.on.other", { name, date });
}

export const reviewedText = (t: T, { name, isMe }: RenewalActor) => (isMe ? t("renewal.health.byMe") : t("renewal.health.by", { name }));

/** Who did the step for each one: everything of the same person together, in the order of the members. */
export function byActor(members: readonly RenewalMember[], actorOf: (m: RenewalMember) => RenewalActor | undefined): { by: RenewalActor; members: RenewalMember[] }[] {
  const groups: { by: RenewalActor; members: RenewalMember[] }[] = [];
  for (const m of members) {
    const by = actorOf(m);
    if (!by) continue;
    const same = groups.find((g) => g.by.isMe === by.isMe && g.by.name === by.name && g.by.at.slice(0, 10) === by.at.slice(0, 10));
    if (same) same.members.push(m);
    else groups.push({ by, members: [m] });
  }
  return groups;
}

/** Of the consents, whoever signed last. */
export function actorOf(m: RenewalMember, step: RenewalStepName): RenewalActor | undefined {
  if (step !== "consents") return m.steps[step]?.by;
  return m.consents.flatMap((c) => c.by ?? []).sort((a, b) => a.at.localeCompare(b.at)).at(-1);
}

export const STEP_TITLE: Record<RenewalStepName, readonly [family: MessageKey, me: MessageKey]> = {
  decision: ["renewal.step.decision", "renewal.step.me.decision"],
  data: ["renewal.step.data", "renewal.step.me.data"],
  health: ["renewal.step.health", "renewal.step.me.health"],
  documents: ["renewal.step.documents", "renewal.step.me.documents"],
  consents: ["renewal.step.consents", "renewal.step.me.consents"],
};
export const GO_ON: Record<RenewalStepName | "summary", MessageKey> = {
  decision: "renewal.goOn.decision",
  data: "renewal.goOn.data",
  health: "renewal.goOn.health",
  documents: "renewal.goOn.documents",
  consents: "renewal.goOn.consents",
  summary: "renewal.goOn.summary",
};

const CONSENT: Record<ConsentAnswer, MessageKey> = { signed: "renewal.consents.signed", yes: "sign.yes", no: "sign.no" };
export const consentText = (t: T, answer: ConsentAnswer) => t(CONSENT[answer]);

/** What somebody else has said, in a sentence. Of health, only that it has been looked at. */
export function saysText(t: T, locale: Locale, answer: StepAnswer, now: RenewalMember, members: readonly RenewalMember[]): string {
  if (answer.step === "consents") {
    const signed = now.consents.find((c) => c.answer && answer.signatures.some((s) => s.versionId === c.versionId));
    return signed ? `${signed.name}: ${consentText(t, signed.answer!)}` : "";
  }
  const said = now.steps[answer.step as SavedStep]?.answer;
  const list = namesOf(locale, members);
  const many = members.length > 1 ? "many" : "one";
  if (answer.step === "decision") return t(`renewal.says.${said === "continues" ? "continues" : "notContinues"}.${isOnlyMe(members) ? "me" : many}`, { list });
  if (answer.step === "data") return t(said === "changed" ? "renewal.says.data.changed" : "renewal.says.data.same");
  if (answer.step === "documents") return t(said === "later" ? "renewal.says.documents.later" : "renewal.says.documents.seen");
  return t("renewal.says.health");
}

/** «Hoy, 19:42», or the day. */
export const whenText = (t: T, locale: Locale, at: string) => (isToday(at) ? t("renewal.today", { time: timeOfDay(locale, at) }) : dayMonth(locale, at));

/** What the group has to look at, of what the family changed. Of health it never says there is something. */
export function inReviewOf(t: T, locale: Locale, m: RenewalMember, record: RenewalRecord | undefined): string[] {
  const pending = m.steps.data?.answer === "changed" ? FIELDS.filter((f) => record?.data?.pendingDataFields?.includes(f)) : [];
  const [field, ...more] = pending;
  const data = !field ? [] : more.length === 0 ? [t(`renewal.new.${field satisfies DataField}`)] : [t("renewal.new.several", { list: joinNames(locale, pending.map((f) => t(FIELD_TITLE[f]).toLocaleLowerCase())) })];
  return [...data, ...(record?.documents ?? []).filter((d) => d.openRequest).map((d) => d.type.name)];
}

/** «Tarjeta sanitaria, antes del mar 30 nov». `of`, whose it is, if it has to be said. */
export function laterText(t: T, locale: Locale, d: FamilyDocument, of?: string) {
  const document = d.type.name;
  if (d.status === "expiring-soon" && d.expiresOn) {
    const date = weekdayDate(locale, d.expiresOn);
    return of ? t("renewal.beforeOf", { document, date, name: of }) : t("renewal.before", { document, date });
  }
  return of ? t("renewal.documentOf", { document, name: of }) : document;
}
export const laterOf = (record: RenewalRecord | undefined) => toDeliver(record);

/** Texts that may be left without an answer, and were. */
export const unansweredOf = (m: RenewalMember) => m.consents.filter((c) => !c.answer).map((c) => c.name);
