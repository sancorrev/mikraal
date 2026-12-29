import type { Child, ChildRecord, MyChildren, SeenGuardian } from "../../children/types";
import type { MyContexts } from "../../contexts/types";
import type { MyRecord } from "../../me/types";
import { Problem } from "../server";
import { openChangeOf } from "./data-changes";
import { countOf } from "./documents";
import { activeChildren, childWith, holderOf, myName, worldOf } from "./state";
import { ALL, SERGIO_RIGHTS, type FakeChild, type World } from "./worlds";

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

const asChild = ({ id, name, surnames, section, myRights }: FakeChild): Child => ({ id, name, surnames, section, myRights });

/** listMyChildren */
export function children(sessionId: string | undefined): MyChildren {
  const w = worldOf(sessionId);
  if (!w.activeGroupId) throw new Problem(409, "no-active-group");
  const failed = w.failing.includes("documents");
  return {
    children: activeChildren(w).map((c) => (failed || !c.myRights.includes("view") ? asChild(c) : { ...asChild(c), documents: countOf(w, c) })),
    ...(failed ? { unavailable: ["documents"] } : {}),
  };
}

/** How to reach somebody, and which of their data are under review. */
function contact(w: World, person: FakeChild) {
  const { address, phone, school } = person;
  const open = openChangeOf(w, person);
  return { address, ...(phone ? { phone } : {}), ...(school ? { school } : {}), ...(open ? { pendingDataFields: open.fields } : {}) };
}

/** viewMyRecord */
export function myRecord(sessionId: string | undefined): MyRecord {
  const w = worldOf(sessionId);
  const person = holderOf(w);
  const { id, name, surnames, birthDate, section, inGroupSince, authorizations } = person;
  return { id, name, surnames, birthDate, section, inGroupSince, authorizations, ...contact(w, person), version: 1 };
}

/** changeAuthorization: exactly these rights, and confirmed now. */
export function authorize(sessionId: string | undefined, personId: string, body: Record<string, unknown>): MyRecord {
  const found = holderOf(worldOf(sessionId)).authorizations.find((a) => a.personId === personId);
  if (!found) throw new Problem(404, "not-found");
  const { rights } = body;
  if (!Array.isArray(rights) || !rights.every((r) => ALL.includes(r))) throw new Problem(400, "invalid-request");
  Object.assign(found, { rights: ALL.filter((r) => rights.includes(r)), confirmedAt: new Date().toISOString() });
  return myRecord(sessionId);
}

const PEOPLE = {
  carla: { personId: "0193f1a0-0000-7000-a000-000000000021", name: "Carla", surnames: "Molina Ruiz", relationship: "mother" },
  sergio: { personId: "0193f1a0-0000-7000-a000-000000000022", name: "Sergio", surnames: "Vidal Peña", relationship: "father" },
};

/** Nora's and Mario's parents, as the account sees them. */
export function guardiansOf(sessionId: string | undefined): SeenGuardian[] {
  const amSergio = myName(sessionId).name === PEOPLE.sergio.name;
  return [
    { ...PEOPLE.carla, rights: ALL, isMe: !amSergio },
    { ...PEOPLE.sergio, rights: SERGIO_RIGHTS, isMe: amSergio },
  ];
}

/** viewChildRecord */
export function record(sessionId: string | undefined, memberId: string): ChildRecord {
  const w = worldOf(sessionId);
  const child = childWith(w, memberId, "view");
  return {
    ...asChild(child),
    birthDate: child.birthDate,
    inGroupSince: child.inGroupSince,
    adult: false,
    managedByHolder: false,
    guardians: guardiansOf(sessionId),
    authorizedToPickUp: [PEOPLE.carla, PEOPLE.sergio].map(({ personId, name, surnames }) => ({ personId, name, surnames })),
    ...contact(w, child),
    version: 1,
  };
}
