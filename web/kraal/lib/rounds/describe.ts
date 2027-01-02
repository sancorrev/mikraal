import type { Status } from "@/components/StatusChip";
import { dayOf, shortDay } from "../activities/days";
import type { Locale, MessageKey, Translate } from "../i18n";
import type { Preview, PreviewMember, RenewalStatus, TrackedMember, Tracking } from "./types";

// ---- Before opening

export const changesSection = ({ from, to, stays, outcome }: PreviewMember) => outcome !== "renews" || stays || from?.id !== to?.id;

/** Whoever is too old for every section cannot stay either. */
export const canStay = ({ from, to, stays, outcome }: PreviewMember) => !stays && from !== undefined && outcome !== "over-age" && from.id !== to?.id;

export function placeStatus(t: Translate, { from, to, stays, outcome }: PreviewMember): Status {
  if (outcome === "over-age") return { kind: "action", label: t(from ? "rounds.move.overAge" : "rounds.move.overAge.any", { section: from?.name ?? "" }) };
  if (outcome === "no-section") return { kind: "action", label: t("rounds.move.noSection") };
  if (stays) return { kind: "neutral", label: t("rounds.move.stays") };
  return from?.id === to?.id ? { kind: "note", label: t("rounds.move.same") } : { kind: "note", label: t(from ? "rounds.move.moves" : "rounds.move.joins") };
}

/** «De Castores a Manada», for a phone. */
export function placeInWords(t: Translate, { from, to }: PreviewMember): string {
  if (!to) return from ? t("rounds.move.now", { section: from.name }) : t("roster.noSection");
  if (!from) return t("rounds.move.to", { to: to.name });
  return from.id === to.id ? t("rounds.move.keeps", { section: to.name }) : t("rounds.move.fromTo", { from: from.name, to: to.name });
}

export const overCapacity = ({ sections }: Preview) => sections.filter((one) => one.overCapacity);

// ---- While it is open

/** What asks for something first. */
export const RENEWAL_STATUSES = ["not_continuing", "pending", "in_progress", "completed", "withdrawn"] as const satisfies readonly RenewalStatus[];
export const countOf = ({ notContinuing, notStarted, inProgress, renewed, withdrawn }: Tracking["totals"]): Readonly<Record<RenewalStatus, number>> => ({
  not_continuing: notContinuing,
  pending: notStarted,
  in_progress: inProgress,
  completed: renewed,
  withdrawn,
});
export const everybody = (totals: Tracking["totals"]) => Object.values(countOf(totals)).reduce((sum, count) => sum + count, 0);

/** Of several: «Renovadas». */
export const statusLabel = (status: RenewalStatus): MessageKey => `renewal.status.${status}`;
const KIND: Readonly<Record<RenewalStatus, Status["kind"]>> = { not_continuing: "action", pending: "neutral", in_progress: "neutral", completed: "done", withdrawn: "note" };
/** Of one: «Renovada». */
export const renewalStatus = (t: Translate, { status }: Pick<TrackedMember, "status">): Status => ({ kind: KIND[status], label: t(`renewal.one.${status}`) });

export type Followed = TrackedMember & { to: Tracking["sections"][number]["section"] };
/** Everybody in one list, what asks for something first. */
export const followed = ({ sections }: Tracking): Followed[] =>
  sections
    .flatMap(({ section, members }) => members.map((member) => ({ ...member, to: section })))
    .sort((a, b) => RENEWAL_STATUSES.indexOf(a.status) - RENEWAL_STATUSES.indexOf(b.status));

/** Not going on is an answer: whoever gave it is not reminded. */
export const isUnfinished = ({ status }: Pick<TrackedMember, "status">) => status === "pending" || status === "in_progress";

/** The last thing that happened with somebody: «Recordado el jue 24 jun». */
export function lastThing(t: Translate, member: TrackedMember, timeZone: string, locale: Locale): string {
  const { status, completedAt, decidedAt, lastDay, updatedAt, lastRemindedAt } = member;
  const said = (key: MessageKey, moment: string) => t(key, { date: shortDay(dayOf(moment, timeZone), locale) });
  if (status === "completed" && completedAt) return said("renewal.last.completed", completedAt);
  if (status === "not_continuing" && decidedAt) return said("renewal.last.decided", decidedAt);
  if (status === "withdrawn") return lastDay ? t("renewal.last.left", { date: shortDay(lastDay, locale) }) : "";
  if (lastRemindedAt && !(updatedAt && updatedAt > lastRemindedAt)) return said("renewal.last.reminded", lastRemindedAt);
  return updatedAt ? said("renewal.last.step", updatedAt) : t("renewal.last.notReminded");
}
