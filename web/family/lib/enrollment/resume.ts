import type { GroupPublicProfile } from "../groups/types";
import type { LocalDraft } from "./local-draft";
import { STEPS } from "./steps";
import type { Enrollment } from "./types";

/** The first step of an application with something still to write. */
export function firstUnfinishedStep({ member, guardians }: Pick<Enrollment, "member" | "guardians">): string {
  if (!member.name || !member.surnames) return STEPS.name;
  if (!member.birthDate) return STEPS.birth;
  return guardians.some((g) => g.isMe && g.relationship) ? STEPS.review : STEPS.guardians;
}

/** An application left halfway on another device, as the steps keep it on this one. */
export function draftFrom(owner: string, enrollment: Enrollment, group: GroupPublicProfile): LocalDraft {
  const { id, forWhom, member, guardians } = enrollment;
  return {
    owner,
    draft: { id, groupId: group.id, forWhom, member, guardians },
    group: { id: group.id, name: group.name, roundName: group.roundName, sections: group.sections },
    step: firstUnfinishedStep(enrollment),
    siblings: Boolean(member.siblingsInGroup),
  };
}
