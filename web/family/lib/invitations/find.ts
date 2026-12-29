import type { MessageKey } from "@mikraal/common/i18n";
import { ApiError } from "../http";
import type { Invitations, PendingInvitation } from "./types";

/** Why an invitation cannot be answered. */
export type Refusal = "expired" | "used" | "cancelled" | "other-email" | "not-yet-adult" | "none";

const REFUSALS: Partial<Record<string, Refusal>> = {
  "invitation-expired": "expired",
  "invitation-used": "used",
  "invitation-cancelled": "cancelled",
  "invitation-for-another-email": "other-email",
  "not-yet-adult": "not-yet-adult",
  // The person it is about already has an account: there is nothing left to accept.
  conflict: "used",
  "not-found": "none",
};

export const refusalOf = (e: unknown) => (e instanceof ApiError ? REFUSALS[e.code] : undefined);

export interface RefusalText {
  title: MessageKey;
  /** With `{email}` where the account's address goes, if it has it. */
  help: MessageKey;
}

export const REFUSAL_TEXT: Record<Refusal, RefusalText> = {
  expired: { title: "invitation.expired", help: "invitation.expiredHelp" },
  used: { title: "invitation.used", help: "invitation.usedHelp" },
  cancelled: { title: "invitation.cancelled", help: "invitation.cancelledHelp" },
  "other-email": { title: "invitation.otherEmail", help: "invitation.otherEmailHelp" },
  "not-yet-adult": { title: "invitation.notYetAdult", help: "invitation.notYetAdultHelp" },
  none: { title: "invitation.none", help: "invitation.noneHelp" },
};

export type Found = { invitation: PendingInvitation } | { refusal: Refusal };

/**
 * The invitation of a link. The contract cannot look one up, only list those waiting for the account's email and answer
 * one. Everything that can be accepted is in that list, so for one that is not there, trying to accept it changes nothing
 * and is how the server says why. Whose it is or which group sent it is never known.
 */
export async function findInvitation(api: Pick<Invitations, "pending" | "accept">, id: string): Promise<Found> {
  const invitation = (await api.pending()).find((i) => i.id === id);
  if (invitation) return { invitation };
  try {
    await api.accept(id);
    return { refusal: "used" };
  } catch (e) {
    const refusal = refusalOf(e);
    // An address cut short is not an identifier: the server refuses it as an invalid request.
    if (!refusal && !(e instanceof ApiError && e.status === 400)) throw e;
    return { refusal: refusal ?? "none" };
  }
}
