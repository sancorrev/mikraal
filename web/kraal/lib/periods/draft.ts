import { yearAfter } from "../dates";
import type { NewPeriod } from "./types";

/** Limit of the contract. */
export const MESSAGE_LENGTH = 1000;

export interface PeriodDraft {
  /** Everybody, also whoever joins later in a new section. Otherwise, only the chosen ones. */
  isForAll: boolean;
  sectionIds: ReadonlySet<string>;
  deadline: string;
  message: string;
}

export const EMPTY_DRAFT: PeriodDraft = { isForAll: true, sectionIds: new Set(), deadline: "", message: "" };

export type PeriodGap = "no-sections" | "no-deadline" | "past-deadline" | "far-deadline" | "no-message";
/** The field each thing is missing in. */
export const FIELD_OF = {
  "no-sections": "sections",
  "no-deadline": "deadline",
  "past-deadline": "deadline",
  "far-deadline": "deadline",
  "no-message": "message",
} as const satisfies Record<PeriodGap, string>;

/** The first thing that is missing. `today` is the group's. */
export function periodGap({ isForAll, sectionIds, deadline, message }: PeriodDraft, today: string): PeriodGap | undefined {
  if (!isForAll && sectionIds.size === 0) return "no-sections";
  if (!deadline) return "no-deadline";
  if (deadline < today) return "past-deadline";
  if (deadline > yearAfter(today)) return "far-deadline";
  return message.trim() ? undefined : "no-message";
}

export const periodOf = (id: string, { isForAll, sectionIds, deadline, message }: PeriodDraft): NewPeriod => ({
  id,
  sectionIds: isForAll ? [] : [...sectionIds],
  deadline,
  message: message.trim(),
});
