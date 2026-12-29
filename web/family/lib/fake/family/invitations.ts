import type { AcceptedInvitation, PendingInvitation } from "../../invitations/types";
import { Problem } from "../server";
import { worldOf } from "./state";
import type { FakeInvitation, World } from "./worlds";

/** The fake invitations of package 03, with the refusals of the backend. */
const PENDING = ["id", "groupId", "groupName", "type", "people", "expiresIn"] as const;

/** listMyInvitations */
export const invitations = (sessionId: string | undefined) => ({
  invitations: worldOf(sessionId).invitations.map((i) => Object.fromEntries(PENDING.map((k) => [k, i[k]])) as unknown as PendingInvitation),
});

function usable(w: World, body: Record<string, unknown>): FakeInvitation {
  const { invitationId } = body;
  if (typeof invitationId !== "string") throw new Problem(400, "invalid-request");
  const code = w.closedInvitations[invitationId];
  if (code) throw new Problem(code === "invitation-for-another-email" ? 403 : code === "invitation-used" ? 409 : 410, code);
  const found = w.invitations.find((i) => i.id === invitationId);
  if (!found) throw new Problem(404, "not-found");
  return found;
}

function close(w: World, { id }: FakeInvitation) {
  w.invitations = w.invitations.filter((i) => i.id !== id);
  w.closedInvitations[id] = "invitation-used";
}

/** acceptInvitation */
export function accept(sessionId: string | undefined, body: Record<string, unknown>): AcceptedInvitation {
  const w = worldOf(sessionId);
  const invitation = usable(w, body);
  if (invitation.notYetAdult) throw new Problem(409, "not-yet-adult");
  const { groupId, groupName, type, joins } = invitation;
  close(w, invitation);
  if (!w.groups.some((g) => g.id === groupId)) w.groups.push({ id: groupId, name: groupName });
  w.children.push(...joins.children);
  w.holder ??= joins.holder;
  w.requests.push(...(joins.requests ?? []));
  w.signatures.push(...(joins.signatures ?? []));
  w.types = joins.types;
  w.texts = { ...joins.texts, ...w.texts };
  return { groupId, type };
}

/** rejectInvitation */
export function reject(sessionId: string | undefined, body: Record<string, unknown>) {
  const w = worldOf(sessionId);
  close(w, usable(w, body));
}
