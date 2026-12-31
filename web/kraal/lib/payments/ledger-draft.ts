import { centsUpTo } from "../money";
import type { NewMovement } from "./types";

/** The limit of the contract: more than what a family can be asked for. */
const MOST_IN_A_MOVEMENT = 10_000_000;

/** What is being written down, as it is in the fields. */
export interface MovementDraft {
  kind: NewMovement["kind"];
  concept: string;
  amount: string;
  date: string;
  /** Empty, of the group in general. */
  sourceId: string;
}

export type DateGap = "no-date" | "future" | "old";
/** When money came in or went out: today, or up to a year ago. */
export function dateGap(date: string, today: string): DateGap | undefined {
  if (!date) return "no-date";
  if (date > today) return "future";
  return date < yearBefore(today) ? "old" : undefined;
}
/** 29 February becomes 28: the server counts it so. */
const yearBefore = (day: string) => `${Number(day.slice(0, 4)) - 1}${day.slice(4) === "-02-29" ? "-02-28" : day.slice(4)}`;

export type MovementGap = { field: "concept" } | { field: "amount" } | { field: "date"; gap: DateGap };
/** The first thing that is missing, in the order of the form. */
export function movementGap({ concept, amount, date }: MovementDraft, today: string): MovementGap | undefined {
  if (!concept.trim()) return { field: "concept" };
  if (!centsUpTo(MOST_IN_A_MOVEMENT, amount)) return { field: "amount" };
  const gap = dateGap(date, today);
  return gap && { field: "date", gap };
}

export const movementOf = (id: string, { kind, concept, amount, date, sourceId }: MovementDraft): NewMovement => ({
  id,
  kind,
  concept: concept.trim(),
  amountCents: centsUpTo(MOST_IN_A_MOVEMENT, amount)!,
  date,
  ...(sourceId ? { sourceId } : {}),
});
