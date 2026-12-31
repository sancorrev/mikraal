import type { Status } from "@/components/StatusChip";
import { daysAfter, todayIn } from "../dates";
import type { Locale, Translate } from "../i18n";
import type { KeptData, RightsRequest, WithdrawalSummary } from "./types";

/** From how many days before the last one it is said how many are left. */
const SOON = 7;

/** Absent once their data are deleted: only that there was a request is left. */
export const memberName = (t: Translate, { member }: Pick<RightsRequest, "member">) => (member ? `${member.name} ${member.surnames}` : t("rights.nobody"));
export const askedBy = ({ submittedBy }: Pick<RightsRequest, "submittedBy">) => submittedBy && `${submittedBy.name} ${submittedBy.surnames}`;

/** Whoever is out only asks for the deletion: the group cannot make them leave twice. */
export type Asked = "withdrawal" | "erasure" | "only-erasure";
export const askedFor = ({ kind }: Pick<RightsRequest, "kind">, inGroup: boolean): Asked => (kind === "withdrawal" ? "withdrawal" : inGroup ? "erasure" : "only-erasure");

/** Whole days until `day`; negative once it has passed. */
export const daysUntil = (day: string, today: string) => Math.round((Date.parse(day) - Date.parse(today)) / 86_400_000);

export interface Term {
  text: string;
  /** It asks for something from whoever is looking. */
  isPressing: boolean;
}
/** How the last day to answer goes. The server is the one that says it has passed. */
export function termOf(t: Translate, { answerBy, overdue }: Pick<RightsRequest, "answerBy" | "overdue">, today: string): Term {
  const left = daysUntil(answerBy, today);
  if (overdue) return { text: left === -1 ? t("rights.passed.one") : t("rights.passed.many", { count: -left }), isPressing: true };
  return { text: left <= 0 ? t("rights.left.today") : left === 1 ? t("rights.left.one") : t("rights.left.many", { count: left }), isPressing: left <= SOON };
}

const KINDS: Readonly<Record<RightsRequest["status"], Status["kind"]>> = { submitted: "neutral", accepted: "neutral", rejected: "note", cancelled: "note", completed: "done" };
export const stateOf = (t: Translate, { status }: Pick<RightsRequest, "status">): Status => ({ kind: KINDS[status], label: t(`rights.state.${status}`) });

/** In the list: only what presses, or how it ended. */
export function marksOf(t: Translate, request: RightsRequest, today: string): Status[] {
  if (request.status !== "submitted") return [stateOf(t, request)];
  if (request.overdue) return [{ kind: "action", label: t("rights.overdue") }];
  const { text, isPressing } = termOf(t, request, today);
  return isPressing ? [{ kind: "action", label: text }] : [];
}

/** The deletion starts a whole day after the last one, or after the answer if they had already left. */
export const erasureDay = (lastDay: string | undefined, answeredOn: string) =>
  [lastDay && daysAfter(lastDay, 2), daysAfter(answeredOn, 1)].filter((day) => day !== undefined).sort().at(-1)!;
export const dayOf = (moment: string, timeZone: string) => todayIn(timeZone, new Date(moment));

/** «domingo 15 de noviembre». */
export const longDay = (day: string, locale: Locale) => new Intl.DateTimeFormat(locale, { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" }).format(new Date(day)).replace(",", "");
/** «ago 2031»: years away, the day says nothing. */
const monthOf = (day: string, locale: Locale) => new Intl.DateTimeFormat(locale, { month: "short", year: "numeric", timeZone: "UTC" }).format(new Date(day)).replaceAll(".", "").replace(" de ", " ");

export interface Kept {
  what: string;
  until: string;
  /** Asking for the deletion takes it away before. */
  isErasable: boolean;
}
/** What has the same end goes together, in the server's order. */
export function keptOf(t: Translate, keeps: readonly KeptData[], locale: Locale): Kept[] {
  const together = new Map<string, KeptData[]>();
  for (const one of keeps) {
    const key = `${one.until}/${one.onErasure}`;
    together.set(key, [...(together.get(key) ?? []), one]);
  }
  const list = new Intl.ListFormat(locale, { type: "conjunction" });
  return [...together.values()].map((same) => {
    const what = list.format(same.map(({ category }) => t(`kept.${category}`)));
    return { what: what.charAt(0).toLocaleUpperCase(locale) + what.slice(1), until: monthOf(same[0]!.until, locale), isErasable: same[0]!.onErasure === "erase" };
  });
}

export interface Closed {
  key: string;
  what: string;
  how: string;
}
/** What leaving closes. What there is none of is not said. */
export function closedOf(t: Translate, { closes, section }: Pick<WithdrawalSummary, "closes" | "section">): Closed[] {
  const count = (key: "payments" | "signups" | "openRequests" | "kraalAccess"): Closed[] => {
    const n = closes[key];
    const form = n === 1 ? "one" : "many";
    return n === 0 ? [] : [{ key, what: t(`leave.closes.${key}.${form}`, { count: n, section: section?.name ?? "" }), how: t(`leave.closes.${key}.how.${form}`) }];
  };
  return [...count("payments"), ...count("signups"), ...count("openRequests"), ...(section ? count("kraalAccess") : [])];
}

type DayGap = "day.missing" | "day.early" | "day.late";
/** What is wrong with the last day, before asking the server. */
export function dayGap(day: string, { firstPossibleDay, lastPossibleDay }: Pick<WithdrawalSummary, "firstPossibleDay" | "lastPossibleDay">): DayGap | undefined {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return "day.missing";
  if (firstPossibleDay && day < firstPossibleDay) return "day.early";
  if (lastPossibleDay && day > lastPossibleDay) return "day.late";
  return undefined;
}
