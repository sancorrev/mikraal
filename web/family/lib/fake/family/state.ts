import { Problem, requireVerified, view } from "../server";
import type { FamilyName } from "./names";
import { createWorld, type FakeChild, type World } from "./worlds";
import type { Right } from "../../children/types";

/** Which invented family each account has. The example account has one; a new account is in no group, as in real life. */
const memory = ((globalThis as { __mikraalFakeFamilies?: Map<string, World> }).__mikraalFakeFamilies ??= new Map());
const EXAMPLE = "carla.molina@example.com";

function email(sessionId: string | undefined): string {
  const { email: address } = requireVerified(sessionId);
  if (!address) throw new Problem(401, "unauthenticated");
  return address;
}

export function worldOf(sessionId: string | undefined): World {
  const who = email(sessionId);
  const found = memory.get(who) ?? createWorld(who === EXAMPLE ? "familia" : "sin-grupo");
  memory.set(who, found);
  return found;
}

export function chooseFamily(sessionId: string | undefined, name: FamilyName) {
  memory.set(email(sessionId), createWorld(name));
}

/** «Carla Molina Ruiz», of the account. */
export function myName(sessionId: string | undefined) {
  const { account } = view(requireVerified(sessionId));
  return { name: account?.name ?? "", full: `${account?.name ?? ""} ${account?.surnames ?? ""}`.trim() };
}

export const activeChildren = (w: World): FakeChild[] => w.children.filter((c) => c.groupId === w.activeGroupId);

/** The child, if the account has the right. Somebody else's answers as if it did not exist. */
export function childWith(w: World, memberId: string, ...rights: Right[]): FakeChild {
  if (!w.activeGroupId) throw new Problem(409, "no-active-group");
  const child = activeChildren(w).find((c) => c.id === memberId);
  if (!child) throw new Problem(404, "not-found");
  if (rights.length > 0 && !rights.some((r) => child.myRights.includes(r))) throw new Problem(403, "missing-right");
  return child;
}
