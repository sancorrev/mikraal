import { centsOf, writtenAmount } from "../money";
import type { SignUpConditions } from "./types";

/** The parts a price can be paid in, as they are in the fields. None: it is paid at once. */
export interface PartDraft {
  date: string;
  amount: string;
}

/** Limits of the contract. */
export const FEWEST_PARTS = 2;
export const MOST_PARTS = 12;

export type PartGap = "part-no-date" | "part-date-order" | "part-too-late" | "part-no-amount" | "part-past" | "parts-sum";
export interface MissingInParts {
  gap: PartGap;
  /** `part-date-0`, `part-amount-1` or `parts`: which field to go to. */
  field: string;
}

export const partsOf = (signUp: SignUpConditions | undefined): PartDraft[] =>
  (signUp?.instalments ?? []).map(({ dueDate, amountCents }) => ({ date: dueDate, amount: writtenAmount(amountCents) }));

export const totalOf = (parts: readonly PartDraft[]) => parts.reduce((sum, { amount }) => sum + (centsOf(amount) ?? 0), 0);

/** Split equally, with the cents left over in the first ones. */
function evenly(cents: number, count: number): string[] {
  const each = Math.floor(cents / count);
  return Array.from({ length: count }, (_, at) => writtenAmount(each + (at < cents % count ? 1 : 0)));
}

const withAmounts = (parts: readonly PartDraft[], cents: number) => evenly(cents, parts.length).map((amount, at) => ({ date: parts[at]!.date, amount }));
/** Nobody has written other amounts: they can follow the price, and how many they are. */
const isEven = (parts: readonly PartDraft[], cents: number) => evenly(cents, parts.length).every((amount, at) => amount === parts[at]!.amount);

function resized(parts: readonly PartDraft[], next: readonly PartDraft[], price: string): readonly PartDraft[] {
  const cents = centsOf(price);
  return cents && next.length > 0 && isEven(parts, cents) ? withAmounts(next, cents) : next;
}

const EMPTY_PART: PartDraft = { date: "", amount: "" };
/** The first time there are two at once: in one part, it is not in parts. */
export const partAdded = (parts: readonly PartDraft[], price: string) =>
  parts.length === 0 ? withAmounts([EMPTY_PART, EMPTY_PART], centsOf(price) ?? 0) : resized(parts, [...parts, EMPTY_PART], price);
export const partRemoved = (parts: readonly PartDraft[], at: number, price: string): readonly PartDraft[] =>
  parts.length <= FEWEST_PARTS ? [] : resized(parts, parts.filter((_, n) => n !== at), price);

/** The parts follow the price while they are equal; without a price there is nothing to split. */
export function repriced(parts: readonly PartDraft[], before: string, now: string): readonly PartDraft[] {
  const [old, next] = [centsOf(before), centsOf(now)];
  if (parts.length === 0 || next === undefined) return parts;
  return isEven(parts, old ?? 0) ? withAmounts(parts, next) : parts;
}

/** The last one, at most a year after it ends. */
const latest = (endDate: string) => `${Number(endDate.slice(0, 4)) + 1}${endDate.slice(4)}`;

/** The first thing that is missing in them, in the order they are read. */
export function partGap(parts: readonly PartDraft[], price: string, endDate: string): MissingInParts | undefined {
  for (const [at, { date, amount }] of parts.entries()) {
    const gap = !date ? "part-no-date" : at > 0 && date <= parts[at - 1]!.date ? "part-date-order" : date > latest(endDate) ? "part-too-late" : undefined;
    if (gap) return { gap, field: `part-date-${at}` };
    if (!centsOf(amount)) return { gap: "part-no-amount", field: `part-amount-${at}` };
  }
  return parts.length > 0 && totalOf(parts) !== centsOf(price) ? { gap: "parts-sum", field: "parts" } : undefined;
}

/** A day that went by, unless it already was there: what does not change is not in the way. */
export function latePart(parts: readonly PartDraft[], today: string, before: readonly PartDraft[] = []): MissingInParts | undefined {
  const at = parts.findIndex(({ date }) => date < today && !before.some((one) => one.date === date));
  return at < 0 ? undefined : { gap: "part-past", field: `part-date-${at}` };
}

export const instalmentsOf = (parts: readonly PartDraft[]) => (parts.length === 0 ? undefined : parts.map(({ date, amount }) => ({ dueDate: date, amountCents: centsOf(amount)! })));
