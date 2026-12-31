import { centsOf } from "../money";
import type { FeeTerms, NewFee } from "./types";

/** Limits of the contract. */
export const LENGTHS = { title: 100, holder: 70, iban: 42, message: 500, reason: 500, search: 100, note: 200 } as const;
export const MOST_PARTS = 12;

/** What is being written, as it is in the fields. */
export interface FeeDraft {
  title: string;
  amount: string;
  isForAll: boolean;
  sectionIds: ReadonlySet<string>;
  /** One for each part, in order. */
  dates: readonly string[];
  siblingDiscount: boolean;
}

export const EMPTY_FEE: FeeDraft = { title: "", amount: "", isForAll: true, sectionIds: new Set(), dates: [""], siblingDiscount: true };

export type FeeGap = "no-title" | "no-amount" | "no-sections" | "no-date" | "past-date" | "date-order";
export interface MissingInFee {
  gap: FeeGap;
  /** `title`, `amount`, `sections` or `date-0`: which field to go to. */
  field: string;
}

/** The first thing that is missing, in the order of the form. `today` is the group's. */
export function feeGap({ title, amount, isForAll, sectionIds, dates }: FeeDraft, today: string): MissingInFee | undefined {
  if (!title.trim()) return { gap: "no-title", field: "title" };
  if (!centsOf(amount)) return { gap: "no-amount", field: "amount" };
  if (!isForAll && sectionIds.size === 0) return { gap: "no-sections", field: "sections" };
  for (const [at, date] of dates.entries()) {
    const gap = !date ? "no-date" : date < today ? "past-date" : at > 0 && date <= dates[at - 1]! ? "date-order" : undefined;
    if (gap) return { gap, field: `date-${at}` };
  }
  return undefined;
}

/** What the server needs to work out how much each one pays; nothing while something is missing. Its title changes nothing. */
export function termsOf(draft: FeeDraft, today: string): FeeTerms | undefined {
  if (feeGap({ ...draft, title: "-" }, today)) return undefined;
  const { amount, isForAll, sectionIds, dates, siblingDiscount } = draft;
  return { amountCents: centsOf(amount)!, allSections: isForAll, sectionIds: [...sectionIds], dueDates: [...dates], siblingDiscount };
}

export const newFeeOf = (id: string, draft: FeeDraft, today: string): NewFee => ({ id, title: draft.title.trim(), ...termsOf(draft, today)! });
