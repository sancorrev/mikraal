import { openAreas } from "../requests/areas";
import type { Resource } from "../resource";
import type { Summary } from "../workspace/types";
import { appAccess } from "./app-access";
import type { RosterMember } from "./types";

/** Limit of the contract. */
export const ASK_AT_MOST = 200;

/** Whoever reviews documents can ask for them, as the server says in what waits for each person. */
export const canAsk = (summary: Resource<Summary>): boolean =>
  summary.status === "ready" && openAreas(summary.data).some(({ key }) => key === "documents");

/** The families behind some members: those who share a guardian are the same one. */
export function familiesOf(members: readonly RosterMember[]): RosterMember[][] {
  return members.reduce<RosterMember[][]>((families, member) => {
    const isSame = (family: RosterMember[]) =>
      family.some(({ guardians }) => guardians.some(({ personId }) => member.guardians.some((own) => own.personId === personId)));
    return [...families.filter((family) => !isSame(family)), [...families.filter(isSame).flat(), member]];
  }, []);
}

/** The families in which nobody has an account yet. */
export const unreachable = (families: readonly RosterMember[][]): number =>
  families.filter((family) => family.every((member) => ["none", "invited"].includes(appAccess(member)))).length;
