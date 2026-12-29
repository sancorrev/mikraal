import type { Contexts } from "../contexts/types";
import { ApiError } from "../http";
import type { Invitations, PendingInvitation } from "./types";

/**
 * Accepts an invitation and opens its group. `repeated` is a second try after an answer that never came: if the server
 * says it is already used and the account is in the group, the first one had arrived.
 */
export async function join(invitations: Pick<Invitations, "accept">, contexts: Contexts, invitation: PendingInvitation, repeated: boolean) {
  try {
    await invitations.accept(invitation.id);
  } catch (e) {
    const used = e instanceof ApiError && e.code === "invitation-used";
    if (!used || !repeated || !(await contexts.mine()).contexts.some((c) => c.groupId === invitation.groupId && c.family)) throw e;
  }
  // If it cannot be opened now, the person chooses the group on entering.
  await contexts.activate(invitation.groupId).catch(() => undefined);
}
