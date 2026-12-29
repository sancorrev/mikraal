import type { Locale, MessageKey } from "@mikraal/common/i18n";
import { addressLines, FIELD_TITLE } from "../data-changes/describe";
import { FIELDS } from "../data-changes/request";
import { dayMonth, longDay } from "../dates";
import type { FamilyDocument } from "../documents/types";
import { sectionWords } from "../health/describe";
import { joinNames } from "../people";
import type { ChildRecord } from "../children/types";
import type { TogetherBlock } from "./review";
import type { Block, HealthBlockAnswer, PeriodMember } from "./types";

type T = (key: MessageKey, values?: Record<string, string | number>) => string;

/** The account's own record and nobody else's: it is spoken to, without names. */
export const isOnlyMe = (members: readonly Pick<PeriodMember, "isMe">[]) => members.every((m) => m.isMe);
export const namesOf = (locale: Locale, members: readonly { member: { name: string } }[]) => joinNames(locale, members.map((m) => m.member.name));

export function blockTitle(t: T, locale: Locale, block: TogetherBlock, members: readonly PeriodMember[]) {
  if (block === "guardians") return isOnlyMe(members) ? t("review.guardiansMe") : t("child.guardians", { name: namesOf(locale, members) });
  return t(block === "data" ? "review.data" : "child.documents");
}

const CHANGED = { data: "review.data.sent", guardians: "review.guardians.changed", documents: "review.documents.sent", health: "review.health.sent" } as const;

/** «Sigue igual», «Sin rellenar», or what happens with what changed. `mine`, the account answered it. */
export function answerText(t: T, block: Block, answer: HealthBlockAnswer, m: PeriodMember, mine = true) {
  if (answer === "not-filled") return t("review.health.notFilled");
  if (answer === "unchanged") return t(block === "documents" ? "review.seen" : "review.same");
  if (!mine) return t("review.changed");
  if (block === "guardians" && m.isMe) return t("review.guardians.changedMe");
  return t(CHANGED[block], { section: sectionWords(t, m.member.section?.name).reviewer });
}

export type ReviewedData = Pick<ChildRecord, "birthDate" | "address" | "phone" | "school" | "pendingDataFields">;

/** What a card says under each name: first the address, once for those who share it. */
export function dataLines(t: T, locale: Locale, people: readonly { name: string; data: ReviewedData }[]): { names: string[]; lines: string[] }[] {
  const addressOf = (d: ReviewedData) => (d.address ? addressLines(d.address) : t("review.noAddress"));
  const own = people.map(({ name, data: d }) => {
    const pending = FIELDS.filter((f) => d.pendingDataFields?.includes(f)).map((f) => t(FIELD_TITLE[f]));
    return {
      names: [name],
      lines: [
        `${longDay(locale, d.birthDate)} · ${d.phone?.replaceAll(" ", "\u00a0") ?? t("review.noPhone")}`,
        ...(d.school ? [d.school] : []),
        ...(pending.length > 0 ? [t("data.fieldsInReview", { list: joinNames(locale, pending) })] : []),
      ],
    };
  });
  if (people.length === 1) return [{ names: own[0]!.names, lines: [addressOf(people[0]!.data), ...own[0]!.lines] }];
  const homes = [...new Set(people.map((p) => addressOf(p.data)))];
  return [...homes.map((home) => ({ names: people.filter((p) => addressOf(p.data) === home).map((p) => p.name), lines: [home] })), ...own];
}

/** Those the family delivers: what is signed or filled in has its own way. */
export const delivered = (documents: readonly FamilyDocument[]) => documents.filter((d) => d.type.documentClass === "provide");

/** What there is to say of one of them, or nothing if it is in order. */
export function documentText(t: T, locale: Locale, { status, expiresOn, lastRejected, type }: FamilyDocument): string | undefined {
  const document = type.name;
  if (status === "in-review") return undefined;
  if (lastRejected) return t("review.document.rejected", { document });
  if (status === "missing") return t("review.document.missing", { document });
  if (status === "expired") return t("review.document.expired", { document });
  return status === "expiring-soon" && expiresOn ? t("review.document.expires", { document, date: dayMonth(locale, expiresOn) }) : undefined;
}
export function documentLines(t: T, locale: Locale, documents: readonly FamilyDocument[]): string[] {
  const lines = delivered(documents).flatMap((d) => documentText(t, locale, d) ?? []);
  return lines.length > 0 ? lines : [t("review.documents.none")];
}
