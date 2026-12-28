import type { Child, ChildRecord } from "../../children/types";
import type { MyContexts } from "../../contexts/types";
import { Problem } from "../server";
import { activeChildren, childWith, myName, worldOf } from "./state";
import { ALL, SERGIO_RIGHTS, type FakeChild } from "./worlds";

/** viewMyContexts */
export function contexts(sessionId: string | undefined): MyContexts {
  const w = worldOf(sessionId);
  return {
    ...(w.activeGroupId ? { activeGroupId: w.activeGroupId } : {}),
    secondFactorActive: false,
    contexts: w.groups.map((g) => ({ groupId: g.id, groupName: g.name, family: true, kraal: false })),
  };
}

/** setActiveGroup */
export function activate(sessionId: string | undefined, body: Record<string, unknown>): MyContexts {
  const w = worldOf(sessionId);
  if (!w.groups.some((g) => g.id === body.groupId)) throw new Problem(403, "not-linked-to-group");
  w.activeGroupId = body.groupId as string;
  return contexts(sessionId);
}

/** listMyInvitations */
export const invitations = (sessionId: string | undefined) => ({ invitations: worldOf(sessionId).invitations });

const asChild = ({ id, name, surnames, section, myRights }: FakeChild): Child => ({ id, name, surnames, section, myRights });

/** listMyChildren */
export function children(sessionId: string | undefined) {
  const w = worldOf(sessionId);
  if (!w.activeGroupId) throw new Problem(409, "no-active-group");
  return { children: activeChildren(w).map(asChild) };
}

const PEOPLE = {
  carla: { personId: "0193f1a0-0000-7000-a000-000000000021", name: "Carla", surnames: "Molina Ruiz", relationship: "mother" },
  sergio: { personId: "0193f1a0-0000-7000-a000-000000000022", name: "Sergio", surnames: "Vidal Peña", relationship: "father" },
};

/** viewChildRecord */
export function record(sessionId: string | undefined, memberId: string): ChildRecord {
  const child = childWith(worldOf(sessionId), memberId, "view");
  const amSergio = myName(sessionId).name === PEOPLE.sergio.name;
  return {
    ...asChild(child),
    birthDate: child.birthDate,
    inGroupSince: child.inGroupSince,
    adult: false,
    managedByHolder: false,
    guardians: [
      { ...PEOPLE.carla, rights: ALL, isMe: !amSergio },
      { ...PEOPLE.sergio, rights: SERGIO_RIGHTS, isMe: amSergio },
    ],
    authorizedToPickUp: [PEOPLE.carla, PEOPLE.sergio].map(({ personId, name, surnames }) => ({ personId, name, surnames })),
    address: child.address,
    version: 1,
  };
}
