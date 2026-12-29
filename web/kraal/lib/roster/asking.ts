import type { DocumentType } from "../document-types/types";
import { openAreas } from "../requests/areas";
import type { Resource } from "../resource";
import { holds } from "../workspace/positions";
import type { Role, Summary } from "../workspace/types";
import { appAccess } from "./app-access";
import type { RosterMember } from "./types";

/** Limit of the contract. */
export const ASK_AT_MOST = 200;

/** Whoever reviews documents can ask for them, as the server says in what waits for each person. */
export const canAsk = (summary: Resource<Summary>): boolean =>
  summary.status === "ready" && openAreas(summary.data).some(({ key }) => key === "documents");

const isFor = ({ allSections, sectionIds = [] }: DocumentType["appliesTo"], section?: string) =>
  allSections || (section !== undefined && sectionIds.includes(section));

/**
 * What can be asked of all of them at once: only whoever reviews a document for each one can. The server refuses the
 * whole request otherwise. One to be signed without a published text would reach nobody, and in a section it is not for
 * its text may lack the wording of whoever would read it.
 */
export const askable = (types: readonly DocumentType[], roles: readonly Role[], members: readonly RosterMember[]): DocumentType[] =>
  types.filter(
    ({ archived, documentClass, currentTextVersion, reviewer, appliesTo }) =>
      !archived &&
      (documentClass !== "read-and-sign" || (currentTextVersion !== undefined && members.every(({ section }) => isFor(appliesTo, section?.id)))) &&
      members.every(({ section }) => holds(roles, reviewer, section?.id)),
  );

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
