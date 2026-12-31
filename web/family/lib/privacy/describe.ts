import type { Locale, MessageKey } from "@mikraal/common/i18n";
import type { IconName } from "@/components/ui";
import { addDays, todayIn } from "../activities/days";
import { capital } from "../health/describe";
import { fullDay, dayOnly } from "../payments/describe";
import { joinNames } from "../people";
import { timeOfDay } from "../dates";
import type { AccountDeletionPreview, AffectedPerson, DataCategory, DataExport, Privacy, RetentionRule, RightsRequest } from "./types";

type T = (key: MessageKey, values?: Record<string, string | number>) => string;

// --- How long (45) ---

const CATEGORY: Record<DataCategory, MessageKey> = {
  profile: "retention.profile", documents: "retention.documents", health: "retention.health", activities: "retention.activities",
  signatures: "retention.signatures", audit: "retention.audit", payments: "retention.payments",
};
const PROOF: readonly DataCategory[] = ["signatures", "audit"];

export interface Kept {
  key: string;
  time: string;
  unit: string;
  what: string;
  why: string;
}

/** The unit alone, for the big number, and «5 rondas» in a sentence. */
const unitKey = (r: Pick<RetentionRule, "keepFor" | "unit">): MessageKey =>
  r.unit === "years" ? (r.keepFor === 1 ? "retention.year" : "retention.years") : r.keepFor === 1 ? "retention.round" : "retention.rounds";
export const termOf = (t: T, r: Pick<RetentionRule, "keepFor" | "unit">) => `${r.keepFor}\u00a0${t(unitKey(r))}`;
export const ruleOf = (p: Pick<Privacy, "retention">, category: DataCategory) => p.retention.find((r) => r.category === category);

function why(rules: readonly RetentionRule[]): MessageKey {
  if (rules[0]!.onErasure === "erase") return "retention.erased";
  if (rules.every((r) => r.category === "payments")) return "retention.accounts";
  return rules.every((r) => PROOF.includes(r.category)) ? "retention.proof" : "retention.kept";
}

/** What is kept as long and goes the same way is said once, in the server's order. */
export function kept(t: T, locale: Locale, rules: readonly RetentionRule[]): Kept[] {
  const together = new Map<string, RetentionRule[]>();
  for (const r of rules) {
    const key = [r.keepFor, r.unit, r.onErasure].join();
    together.set(key, [...(together.get(key) ?? []), r]);
  }
  return [...together].map(([key, same]) => ({
    key, time: String(same[0]!.keepFor), unit: t(unitKey(same[0]!)), what: capital(joinNames(locale, same.map((r) => t(CATEGORY[r.category]))), locale), why: t(why(same)),
  }));
}

// --- The copy (44) ---

/** «18 MB», rounded up: nobody is told that it weighs less than it does. */
export function weight(locale: Locale, bytes: number) {
  const [value, unit] = bytes < 1_000_000 ? [Math.max(1, Math.ceil(bytes / 1000)), "KB"] : [Math.ceil(bytes / 1_000_000), "MB"];
  return `${value.toLocaleString(locale)}\u00a0${unit}`;
}
export const copyOf = (t: T, c: Pick<DataExport, "member">) => (!c.member ? t("copy.everybody") : c.member.isMe ? t("copy.onlyMe") : t("copy.only", { name: c.member.name }));
/** «domingo 8 de noviembre a las 19:30». */
export const moment = (t: T, locale: Locale, at: string) => t("copy.moment", { day: fullDay(locale, at), time: timeOfDay(locale, at) });

/**
 * What is told of each copy: what can be downloaded, whatever is on its way and, only if it is the last thing that happened
 * with that person, that it failed or that it is no longer there.
 */
export function worthTelling(copies: readonly DataExport[]): DataExport[] {
  const seen = new Set<string | undefined>();
  return copies.filter((c) => {
    const newest = !seen.has(c.member?.id);
    seen.add(c.member?.id);
    return c.status === "ready" || c.status === "preparing" || newest;
  });
}

// --- Leaving the group (46 and 47) ---

/** The last day the group would have, before sending it. Afterwards the server says it. */
export function answerDay(months: number, today = todayIn(undefined, new Date())) {
  const [year = 0, month = 1, day = 1] = today.split("-").map(Number);
  const last = new Date(Date.UTC(year, month - 1 + months + 1, 0)).getUTCDate();
  return new Date(Date.UTC(year, month - 1 + months, Math.min(day, last))).toISOString().slice(0, 10);
}
/**
 * The day the deletion starts: the server gives one whole day after the last one, or after the answer if that came later,
 * in case it was a mistake.
 */
export function erasureDay(r: Pick<RightsRequest, "lastDay" | "resolvedAt">) {
  const days = [r.lastDay && addDays(r.lastDay, 2), r.resolvedAt && addDays(todayIn(undefined, new Date(r.resolvedAt)), 1)];
  return days.filter((d): d is string => Boolean(d)).sort().at(-1);
}

/** `inGroup`, as the server says of the person now. Whoever had already left only asked for the deletion. */
export function requestTitle(t: T, { kind, member, lastDay, submittedAt }: Pick<RightsRequest, "kind" | "member" | "lastDay" | "submittedAt">, inGroup: boolean) {
  const leaves = lastDay ? lastDay >= todayIn(undefined, new Date(submittedAt)) : inGroup;
  const [one, me]: [MessageKey, MessageKey] =
    kind === "withdrawal" ? ["request.withdrawal", "request.withdrawalMe"] : leaves ? ["request.erasure", "request.erasureMe"] : ["request.onlyErasure", "request.onlyErasureMe"];
  return member.isMe ? t(me) : t(one, { name: member.name });
}

export interface RequestState {
  icon: IconName;
  text: string;
  /** It is still open: it goes first, in lilac. */
  open: boolean;
}
export function requestState(t: T, locale: Locale, r: RightsRequest): RequestState {
  switch (r.status) {
    case "submitted":
      return { icon: "clock", text: t("privacy.waiting", { day: dayOnly(locale, r.answerBy) }), open: true };
    case "accepted":
      return { icon: "check", text: r.lastDay ? t("privacy.accepted", { day: dayOnly(locale, r.lastDay) }) : t("request.accepted"), open: true };
    case "rejected":
      return { icon: "close", text: t("request.rejected"), open: false };
    case "cancelled":
      return { icon: "close", text: t("request.cancelled"), open: false };
    case "completed":
      return { icon: "check", text: t("request.completed"), open: false };
  }
}
/** The last one of each person, unless they took it back: the answer has to be found somewhere. */
export function lastOfEach(requests: readonly RightsRequest[]) {
  const seen = new Set<string>();
  return requests.filter(({ member }) => !seen.has(member.id) && seen.add(member.id)).filter((r) => r.status !== "cancelled");
}

// --- Deleting the account (48) ---

/** Whoever would be left without anybody to answer for them, with the group they are in. */
export const leftAlone = (preview: AccountDeletionPreview) =>
  preview.groups.flatMap((g) => g.people.filter((p) => p.onlyGuardian && p.inGroup && !p.isMe).map((p) => ({ ...p, groupId: g.groupId })));

/** «Nora y Mario», «Tu ficha y Nora». */
export const peopleText = (t: T, locale: Locale, people: readonly AffectedPerson[]) =>
  capital(joinNames(locale, [...people.filter((p) => p.isMe).map(() => t("delete.myRecord")), ...people.filter((p) => !p.isMe).map((p) => p.name)]), locale);
