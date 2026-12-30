import type { MessageKey } from "@mikraal/common/i18n";
import { errorMessage } from "../errors";
import { ApiError } from "../http";

/** What was on screen no longer counts: something changed while it was read. It is asked for again, and nothing was signed. */
const CHANGED: Partial<Record<string, MessageKey>> = {
  "text-version-outdated": "sign.changed",
  "text-mismatch": "sign.changed",
  "missing-right": "sign.rightLost",
  "answer-decided-by-holder": "sign.decidedByHolder",
  "already-signed-up": "signUp.taken",
  "activity-full": "signUp.taken",
  "activity-not-full": "signUp.notFull",
  "activity-signup-closed": "signUp.closed",
  "activity-cancelled": "signUp.cancelled",
  "activity-offer-expired": "answer.expired",
  "activity-signup-not-open": "answer.changedMeanwhile",
};

export const codeOf = (error: unknown) => (error instanceof ApiError ? error.code : "");

/** `changed`: it has to be read again. Without it, pressing again may work. */
export function whyNot(error: unknown): { changed: boolean; why: MessageKey } {
  const changed = CHANGED[codeOf(error)];
  return changed ? { changed: true, why: changed } : { changed: false, why: errorMessage(error) };
}
